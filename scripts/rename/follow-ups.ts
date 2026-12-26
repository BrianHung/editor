// The steps after apply.ts that regenerate what the rename changes: each package's API snapshot
// (check-readmes and check-api read them) and the registry's built files (check:registry). Both
// only write generated files, so running it again after a rebase redoes them from the sources.
//
//   node scripts/rename/follow-ups.ts
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const run = (cwd: string, command: string, args: string[]) => {
  console.log(`$ (${cwd.slice(root.length + 1) || "."}) ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd, stdio: ["ignore", "ignore", "inherit"] });
};

// API snapshots: one package at a time, so the machine isn't running thirty vitests at once.
for (const dir of readdirSync(join(root, "packages")).sort()) {
  const pkg = join(root, "packages", dir);
  if (existsSync(join(pkg, "test/api.test.ts"))) run(pkg, "npx", ["vitest", "run", "test/api.test.ts", "-u"]);
}

// The registry's built items quote the registry's sources.
run(root, "npm", ["run", "build:registry", "-w", "demo"]);

console.log("\nDone. Now: npm run build && npm run check && npm run typecheck");
