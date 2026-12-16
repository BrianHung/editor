import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import ts from "typescript";
import { expect, test } from "vitest";

const SOURCE = "@editor-components/source";

/** Whether a class member is private (`private x` or `#x`): not API, so free to rename. */
const isPrivate = (member: ts.ClassElement) =>
  !!(ts.getCombinedModifierFlags(member) & ts.ModifierFlags.Private) || (!!member.name && ts.isPrivateIdentifier(member.name));

/** Every class without its private members. */
const withoutPrivates: ts.TransformerFactory<ts.SourceFile> = (context) => (root) => {
  const visit = (node: ts.Node): ts.Node =>
    ts.isClassDeclaration(node)
      ? context.factory.updateClassDeclaration(
          node,
          node.modifiers,
          node.name,
          node.typeParameters,
          node.heritageClauses,
          node.members.filter((m) => !isPrivate(m)),
        )
      : ts.visitEachChild(node, visit, context);
  return ts.visitNode(root, visit) as ts.SourceFile;
};

/** A declaration file without its comments or private members. */
function surface(file: string, text: string): string {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  return ts.createPrinter({ removeComments: true }).printFile(ts.transform(source, [withoutPrivates]).transformed[0] ?? source);
}

/** The package's code entries, as `[subpath, source file]`: every export with a source condition. */
function entriesOf(manifest: { exports?: Record<string, unknown> | undefined }): [string, string][] {
  return Object.entries(manifest.exports ?? {}).flatMap(([subpath, target]) => {
    const source = typeof target === "object" && target !== null ? (target as Record<string, unknown>)[SOURCE] : undefined;
    return typeof source === "string" && /\.tsx?$/.test(source) ? [[subpath, source] as [string, string]] : [];
  });
}

/**
 * Snapshots a package's public API, from its `test/api.test.ts` given `import.meta.dirname`: every
 * name and signature in its declarations, per entry point, comments and private members left out,
 * so a change to them fails until the snapshot is updated on purpose (`npx vitest run -u
 * test/api.test.ts`, with a changeset that says what changed). Members marked `@internal` are
 * stripped (`stripInternal`), so they aren't API.
 *
 * Each entry is built alone, but whole rather than split into shared chunks, so moving code between
 * modules doesn't change it. The package itself and `#internal` stay imports, as its build keeps them.
 */
export function testApi(testDir: string) {
  const packageDir = join(testDir, "..");
  const manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
  const entries = entriesOf(manifest);

  test(`${manifest.name}'s public API is the one in the snapshot`, async () => {
    expect(entries.length, "package.json exports no code entry").toBeGreaterThan(0);
    const out = mkdtempSync(join(tmpdir(), "api-"));
    try {
      const external = [manifest.name, "#internal"].flatMap((name) => ["--external", name]);
      const build = async (source: string, dir: string) => {
        const args = ["tsup", source, "--dts-only", "--format", "esm", "--no-config", "--silent", "--out-dir", dir, ...external];
        await promisify(execFile)("npx", args, { cwd: packageDir });
        const file = `${basename(source).replace(/\.tsx?$/, "")}.d.ts`;
        return surface(file, readFileSync(join(dir, file), "utf8"));
      };
      // Each build is a TypeScript program of its own: a few at a time, not 45 at once.
      const queue = entries.map(([, source], i) => ({ source, i }));
      const apis: string[] = [];
      const worker = async () => {
        for (let job = queue.shift(); job; job = queue.shift()) apis[job.i] = await build(job.source, join(out, String(job.i)));
      };
      await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism() >> 1)) }, worker));
      const api = entries.map(([subpath], i) => `// ${subpath}\n${apis[i]}`).join("\n");
      await expect(api).toMatchFileSnapshot(join(testDir, "__snapshots__/api.d.ts.snap"));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 600_000);
}
