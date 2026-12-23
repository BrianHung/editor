// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CSS, STYLEX, tokensCss, tokensStylex } from "../scripts/gen-tokens";
import { editorTokens, isEditorToken, tokenGroups } from "../src/styles/tokens";

test("tokens.css and tokens.stylex.ts match the manifest", () => {
  // tokens.css and tokens.stylex.ts are written from the manifest: run `npm run gen:tokens -w @editor-components/react`
  expect(readFileSync(CSS, "utf8")).toBe(tokensCss());
  expect(readFileSync(STYLEX, "utf8")).toBe(tokensStylex());
});

test("a token is a name the manifest declares", () => {
  expect(isEditorToken("--editor-font-size")).toBe(true);
  // Page colours are shadcn's; a part's own colour is named for the part (--editor-menu-item-highlight).
  expect(isEditorToken("--editor-foreground")).toBe(false);
  expect(isEditorToken("--editor-my-own-menu-item-height")).toBe(false);
  expect(isEditorToken("--editor-menu-accent")).toBe(false);
  expect(editorTokens.size).toBe(new Set(editorTokens).size);
});

// A custom property resolves where it is declared: one set at the root from another token
// (`--editor-x: var(--editor-y)`) keeps the root's --editor-y, and a style's own value for it never
// reaches --editor-x. A token that follows another is left unset and falls back where it is used.
test("no default is set from another token", () => {
  const copies = tokenGroups.flatMap((group) => group.tokens).filter((token) => token.value?.includes("var(--editor-"));
  expect(copies).toEqual([]);
});

test("a token falls back only to another, never to itself", () => {
  // a token falls back only to another token in the manifest, and never round to itself
  const declared = new Map(tokenGroups.flatMap((group) => group.tokens).map((token) => [token.name, token]));
  for (const { name, fallback } of declared.values()) {
    const seen = new Set([name]);
    for (let next = fallback; next; next = declared.get(next)?.fallback) {
      expect(declared.has(next), `${name} falls back to ${next}, which isn't a token`).toBe(true);
      expect(seen.has(next), `${name}'s fallbacks loop at ${next}`).toBe(false);
      seen.add(next);
    }
  }
});
