// The gates, as one command each:
// - `npm run verify` (this, no argument): what a change must pass to land, in about five minutes.
// - `npm run verify:release` (`--release`): everything, before a release and nightly.
// docs/testing.md says what each runs and why.
//
// Steps run in lanes: a lane's steps one after another, a phase's lanes side by side (two at most, as
// this runs on shared machines), the phases in order, cheapest and likeliest to fail first. The
// first failure stops every lane; the time each step took is printed at the end.
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cacheEnv } from "./caches.mjs";
import { plan } from "./plan.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const release = process.argv.includes("--release");
const env = cacheEnv();

/** A step: its name and its command, run from the root by the shell. */
const step = (name, command, extra = {}) => ({ name, command, env: extra });

// The landing gate. The end-to-end tests run on the demo's sources, so they need no build. The docs
// site's build prerenders every page, so a page whose data no longer fits its tables fails here, and
// its test, with the other workspaces', checks its redirects and type-checks its samples.
const landing = [
  [
    [step("lint", "npm run check"), step("registry", "npm run check:registry")],
    [step("types", "npm run typecheck:fast"), step("site build", "npm run build -w site")],
  ],
  [
    [step("unit", "node scripts/test-all.mjs", { FUZZ_RUNS: env.FUZZ_RUNS ?? "50" })],
    [
      step("e2e", "npm run test:e2e"),
      step("build", "npm run build:packages"),
      step("exports", "npm run check:exports"),
      step("pack", "npm run check:pack"),
      step("install", "npm run check:install -- --quick"),
    ],
  ],
];

// Everything: every workspace's types alone, the long fuzz, the browsers, the site and the install matrix.
const full = [
  [[step("lint", "npm run check"), step("registry", "npm run check:registry")], [step("types", "npm run typecheck")]],
  [
    [step("unit", "node scripts/test-all.mjs", { FUZZ_RUNS: env.FUZZ_RUNS ?? "1000" })],
    [step("build", "npm run build"), step("exports", "npm run check:exports"), step("pack", "npm run check:pack")],
  ],
  [[step("e2e", "npm run test:e2e:release")], [step("site build", "npm run build -w site")]],
  [[step("install", "npm run check:install")]],
];

const phases = release ? full : landing;
// Every step, each marked as it passes: a run that passes fewer than it planned fails, naming them.
const planned = plan(
  release ? "verify:release" : "verify",
  phases.flat(2).map(({ name }) => name),
);
const times = [];
const running = new Set();
let failed = null;

function run({ name, command, env: extra }) {
  return new Promise((done) => {
    const started = Date.now();
    console.log(`\n▶ ${name}: ${command}`);
    // Its own process group, so a failure elsewhere stops it and whatever it started.
    const child = spawn(command, { cwd: root, shell: true, stdio: "inherit", env: { ...env, ...extra }, detached: true });
    running.add(child);
    child.on("exit", (code, signal) => {
      running.delete(child);
      const seconds = (Date.now() - started) / 1000;
      times.push({ name, seconds, ok: code === 0 });
      if (code === 0) planned.done(name);
      if (code !== 0 && !failed) {
        failed = `${name} (${signal ?? `exit ${code}`})`;
        for (const other of running) {
          try {
            process.kill(-other.pid, "SIGTERM");
          } catch {}
        }
      }
      done();
    });
  });
}

async function lane(steps) {
  for (const s of steps) {
    if (failed) return;
    await run(s);
  }
}

const started = Date.now();
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const child of running) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {}
    }
    process.exit(130);
  });
for (const phase of phases) {
  if (failed) break;
  await Promise.all(phase.map(lane));
}
const total = (Date.now() - started) / 1000;
const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, "0")}s` : `${s.toFixed(1)}s`);
console.log(`\n${release ? "verify:release" : "verify"}: ${failed ? `failed at ${failed}` : "passed"} in ${fmt(total)}`);
for (const { name, seconds, ok } of times) console.log(`  ${ok ? "✓" : "✗"} ${name.padEnd(12)} ${fmt(seconds)}`);
if (failed) process.exit(1);
planned.finish();
