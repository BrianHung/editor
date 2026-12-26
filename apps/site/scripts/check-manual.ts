// Each page's Manual install lists the registry items its Command tab adds, so the two tabs install the same thing.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const content = fileURLToPath(new URL("../content", import.meta.url));

function mdxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? mdxFiles(path) : name.endsWith(".mdx") ? [path] : [];
  });
}

const tag = /<PackageManagers dlx="shadcn@latest add ([^"]+)"|<Registry(?:Install|Needs) items="([^"]+)"/g;
const sorted = (names: string[]) =>
  names
    .map((n) => n.trim().replace(/^@editor\//, ""))
    .sort()
    .join(",");

let failed = 0;
for (const mdx of mdxFiles(content)) {
  const text = readFileSync(mdx, "utf8");
  if (text.includes('<TabPanel label="Manual">') && !text.includes("<RegistryInstall ")) {
    console.error(`${relative(process.cwd(), mdx)}: the Manual tab has no <RegistryInstall items>`);
    failed++;
  }
  let command: string | undefined;
  for (const m of text.matchAll(tag)) {
    if (m[1]) command = sorted(m[1].split(/\s+/));
    else if (m[2]) {
      const manual = sorted(m[2].split(","));
      if (manual === command) continue;
      const line = text.slice(0, m.index).split("\n").length;
      console.error(`${relative(process.cwd(), mdx)}:${line}: the Manual tab lists ${manual}, the command adds ${command ?? "nothing"}`);
      failed++;
    }
  }
}
if (failed) process.exit(1);
console.log("Manual tabs match their commands.");
