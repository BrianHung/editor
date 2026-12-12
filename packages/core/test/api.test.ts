// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";

/*
 * Core's public API is frozen: this snapshots every name and signature in the built declarations,
 * comments and private members left out, so a change to them fails until the snapshot is updated on purpose (`npx
 * vitest run -u test/api.test.ts`, with a changeset marked breaking). See DESIGN.md, "Core API".
 * Each entry is built alone, as tsup builds it, but whole rather than split into shared chunks, so
 * moving code between modules doesn't change it.
 */

const entries = ["src/index.ts", "src/binding.ts"];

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
  const [api] = ts.transform(source, [withoutPrivates]).transformed;
  return ts.createPrinter({ removeComments: true }).printFile(api!);
}

test("core's public API is the one in the snapshot", async () => {
  const out = mkdtempSync(join(tmpdir(), "core-api-"));
  try {
    for (const entry of entries)
      execFileSync("npx", ["tsup", entry, "--dts-only", "--silent", "--out-dir", out], { cwd: join(import.meta.dirname, ".."), stdio: "pipe" });
    const files = readdirSync(out)
      .filter((f) => f.endsWith(".d.ts"))
      .sort();
    expect(files).toEqual(["binding.d.ts", "index.d.ts"]);
    const api = files.map((f) => `// ${f}\n${surface(f, readFileSync(join(out, f), "utf8"))}`).join("\n");
    await expect(api).toMatchFileSnapshot("./__snapshots__/api.d.ts.snap");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 60_000);
