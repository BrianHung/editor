// `npm publish --dry-run` for every published package, as `changeset publish` would publish them:
// under the prerelease's dist-tag, without running their scripts (they are built already). It
// publishes nothing. Run it after `npm run build:packages` and `npm run release:prepare`, in a
// checkout you throw away (the release workflow's rehearsal, or a scratch copy; see
// docs/releasing.md). `npm publish --workspaces` can't do this: it stops at the demo, which has no
// version.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { publicPackages, root } from "./manifest.mjs";

const pre = join(root, ".changeset/pre.json");
const tag = existsSync(pre) ? JSON.parse(readFileSync(pre, "utf8")).tag : "latest";

const failed = [];
for (const { dir, manifest } of publicPackages()) {
  try {
    // Provenance needs the workflow's identity, which a dry run doesn't have.
    execFileSync("npm", ["publish", "--dry-run", "--ignore-scripts", "--provenance=false", "--tag", tag], { cwd: dir, stdio: ["ignore", "ignore", "pipe"] });
    console.log(`ready   ${manifest.name}@${manifest.version} (${tag})`);
  } catch (error) {
    failed.push(manifest.name);
    console.error(`failed  ${manifest.name}@${manifest.version}\n${error.stderr}`);
  }
}
if (failed.length) process.exit(1);
