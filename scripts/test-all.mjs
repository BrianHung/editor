// Every workspace's unit tests, a few workspaces at a time (`--jobs <n>`, default 3), each Vitest with
// two workers: what `npm test` runs one workspace after another. Most of a small package's time is
// Vitest starting, so running them side by side is most of the saving. A workspace's output prints
// when it ends, with how long it took; the slowest are listed at the end.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { plan } from "./plan.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const jobs = Number(arg("--jobs", process.env.TEST_JOBS ?? 3));
const workers = String(arg("--workers", process.env.TEST_WORKERS ?? 2));

const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const dirs = json(join(root, "package.json")).workspaces.flatMap((pattern) =>
  pattern.endsWith("/*") ? readdirSync(join(root, pattern.slice(0, -2))).map((name) => `${pattern.slice(0, -2)}/${name}`) : [pattern],
);
// `--skip <dir>` leaves a workspace out (the landing gate leaves out the docs site's checks).
const skipped = process.argv.flatMap((value, i) => (process.argv[i - 1] === "--skip" ? [value] : []));
const tested = dirs
  .filter((dir) => existsSync(join(root, dir, "package.json")) && !skipped.includes(dir))
  .map((dir) => ({ dir, test: json(join(root, dir, "package.json")).scripts?.test }))
  .filter(({ test }) => test)
  // The repo's own tests (the fuzz among them) are the longest: started first, with twice the workers,
  // so they don't end last.
  .sort((a, b) => (b.dir === "test") - (a.dir === "test"));

// Every workspace, each marked as it passes: a run that tests fewer than it planned fails, naming them.
const planned = plan(
  "test-all",
  tested.map(({ dir }) => dir),
);
const times = [];
const failures = [];
const queue = [...tested];
await Promise.all(
  Array.from({ length: jobs }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { dir, test } = next;
      const started = Date.now();
      const [command, args] =
        test === "vitest run"
          ? [join(root, "node_modules/.bin/vitest"), ["run", `--maxWorkers=${dir === "test" ? Number(workers) * 2 : workers}`, "--minWorkers=1"]]
          : ["npm", ["test"]];
      const result = await new Promise((done) =>
        execFile(command, args, { cwd: join(root, dir), maxBuffer: 1 << 28 }, (error, stdout, stderr) => done({ error, output: stdout + stderr })),
      );
      const seconds = (Date.now() - started) / 1000;
      times.push({ dir, seconds });
      const failed = result.error;
      if (failed) failures.push(dir);
      else planned.done(dir);
      // A passing workspace's summary; a failing one's whole output.
      const output = failed
        ? result.output
        : result.output
            .split("\n")
            .filter((line) => /^\s*(Test Files|Tests)\s/.test(line))
            .join("\n");
      console.log(`${failed ? "✗" : "✓"} ${dir} in ${seconds.toFixed(1)}s\n${output}`);
    }
  }),
);
times.sort((a, b) => b.seconds - a.seconds);
console.log(
  `\nslowest: ${times
    .slice(0, 5)
    .map(({ dir, seconds }) => `${dir} ${seconds.toFixed(0)}s`)
    .join(", ")}`,
);
if (failures.length) {
  console.error(`failed: ${failures.join(", ")}`);
  process.exit(1);
}
planned.finish();
