// Fails when a site page's prose, or a package's description, uses a word docs/style-guide.md rules out: hype, filler, "headless",
// "we" and "our", or a sentence ending in "!". Code blocks, inline code and JSX tags are skipped, but
// a tag's `label` and `title`, which readers see, are checked. A guide's code, which readers copy
// into their own app, uses the neutral look: no product look's portal, class or `data-style`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const content = join(root, "apps/site/content");
const banned = /\b(headless|powerful|blazing|seamless(?:ly)?|beautiful(?:ly)?|simply|just|easily|of course|note that|we|our|ours|us)\b|[a-z)]!(?=\s|$)/gi;
// A word a page may keep, as `page: word`, where it names something rather than speaks.
const allowed = new Set([]);

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".mdx") ? [path] : [];
  });

let failed = 0;
for (const file of files(content)) {
  const page = relative(content, file);
  let code = false;
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      if (/^\s*(```|~~~)/.test(line)) code = !code;
      if (code || /^\s*(import|export) /.test(line)) return;
      const prose = line
        .replace(/`[^`]*`/g, "")
        .replace(/<[^>]*>/g, (tag) => [...tag.matchAll(/\b(?:label|title)="([^"]*)"/g)].map((m) => m[1]).join(" "))
        .replace(/\]\([^)]*\)/g, "]");
      for (const [word] of prose.matchAll(banned)) {
        if (allowed.has(`${page}: ${word.toLowerCase()}`)) continue;
        console.error(`apps/site/content/${page}:${i + 1}: "${word}" (docs/style-guide.md)`);
        failed++;
      }
    });
}
// The packages' descriptions, which Installation lists under Packages.
for (const name of readdirSync(join(root, "packages"))) {
  let description;
  try {
    ({ description } = JSON.parse(readFileSync(join(root, "packages", name, "package.json"), "utf8")));
  } catch {
    continue;
  }
  for (const [word] of (description ?? "").replace(/`[^`]*`/g, "").matchAll(banned)) {
    console.error(`packages/${name}/package.json: description: "${word}" (docs/style-guide.md)`);
    failed++;
  }
}
const examples = join(root, "apps/demo/src/pages/examples");
for (const dir of readdirSync(examples).filter((name) => name.startsWith("guide-"))) {
  readFileSync(join(examples, dir, "demo.tsx"), "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const [found] of line.matchAll(/\bStylePortal\b|\bdata-style\b|\bstyle-[a-z]+/g)) {
        console.error(`apps/demo/src/pages/examples/${dir}/demo.tsx:${i + 1}: "${found}": a guide's code uses the neutral look (docs/style-guide.md)`);
        failed++;
      }
    });
}
if (failed) process.exit(1);
