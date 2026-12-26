// The landing gate's type check: what `npm run typecheck` checks, in fewer programs, two at a time,
// each incremental (its build info under node_modules/.cache/tsc), so a second run checks only what
// changed. Every package is one program (tsconfig.packages.json) where `npm run typecheck` makes
// thirty; that one, and the docs site's, run in `npm run verify:release`.
import { execFile } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { plan } from "./plan.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cache = join(root, "node_modules/.cache/tsc");
mkdirSync(cache, { recursive: true });
const tsc = join(root, "node_modules/.bin/tsc");

/** Each program: a name, its tsconfig and the folder it runs in. */
const programs = [
  ["packages", "tsconfig.packages.json", "."],
  ["core", "tsconfig.json", "packages/core"],
  ["demo", "tsconfig.json", "apps/demo"],
  ["repo tests", "tsconfig.json", "test"],
  ["react 18", "tsconfig.json", "test-react18"],
].map(([name, project, dir]) => ({
  name,
  command: tsc,
  args: ["-p", project, "--noEmit", "--incremental", "--tsBuildInfoFile", join(cache, `${name.replace(/\W/g, "-")}.tsbuildinfo`)],
  dir,
}));

const run = promisify(execFile);
let failed = false;
// Every program, each marked as it passes: a run that checks fewer than it planned fails, naming them.
const planned = plan(
  "types",
  programs.map(({ name }) => name),
);
const queue = [...programs];
await Promise.all(
  [0, 1].map(async () => {
    for (let program = queue.shift(); program; program = queue.shift()) {
      const started = Date.now();
      try {
        await run(program.command, program.args, { cwd: join(root, program.dir), maxBuffer: 1 << 26 });
        console.log(`types: ${program.name} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
        planned.done(program.name);
      } catch (error) {
        failed = true;
        console.error(`types: ${program.name} failed\n${error.stdout ?? ""}${error.stderr ?? ""}`);
      }
    }
  }),
);
if (failed) process.exit(1);
planned.finish();
