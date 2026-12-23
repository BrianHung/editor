// Every docs page that moved still answers: content/moved.json maps each old id to a page that
// exists (and an anchor it has, if it names one), no entry shadows a live page, and, where git
// history is at hand, every page git ever removed or renamed under content/docs has an entry.
// A shallow clone has no history to read, so there only the map itself is checked.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("..", import.meta.url));
const docs = join(site, "content/docs");
const moved: Record<string, string> = JSON.parse(readFileSync(join(site, "content/moved.json"), "utf8"));
const errors: string[] = [];
const page = (id: string) => join(docs, id, "index.mdx");
const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

for (const [from, to] of Object.entries(moved)) {
  if (from === "//") continue;
  if (existsSync(page(from))) errors.push(`${from} is a page, so its redirect would hide it`);
  const [id, anchor] = to.replace(/\/(#|$)/, "$1").split("#");
  if (!existsSync(page(id))) {
    errors.push(`${from} moves to ${id}, which isn't a page`);
    continue;
  }
  const headings = [...readFileSync(page(id), "utf8").matchAll(/^#{2,4} (.+)$/gm)].map(([, h]) => slug(h));
  if (anchor && !headings.includes(anchor)) errors.push(`${from} moves to ${to}, but ${id} has no heading #${anchor}`);
}

const git = (...args: string[]) => execFileSync("git", args, { cwd: site, encoding: "utf8" }).trim();
if (existsSync(join(git("rev-parse", "--show-toplevel"), ".git")) && git("rev-parse", "--is-shallow-repository") === "false") {
  const log = git("log", "--diff-filter=RD", "-M", "--name-status", "--format=", "--", "content/docs");
  const gone = new Set(
    log
      .split("\n")
      .map((line) => /^[RD]\d*\t(?:apps\/site\/)?content\/docs\/([^/]+)\/index\.mdx/.exec(line)?.[1])
      .filter((id): id is string => !!id && !existsSync(page(id))),
  );
  for (const id of gone) if (!moved[id]) errors.push(`content/docs/${id} was removed or renamed, and content/moved.json doesn't say where it went`);
}

if (errors.length) {
  console.error(`Moved docs pages:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log(`${Object.keys(moved).length - 1} moved docs pages redirect to pages that exist.`);
