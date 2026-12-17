import { codeLanguages, normalizeCodeLanguage } from "@editor-components/code-block";
import { expect, test } from "vitest";
import { loadLanguage } from "../src/languages";

// code-block stores ```sh, ```shell and the menu's "Shell" as `bash`; `loadLanguage` says it takes
// a name or an alias, but has no `bash`, so a shell block stays plain until the whole module loads.
test("loadLanguage loads every language code-block stores", async () => {
  expect(normalizeCodeLanguage("sh")).toBe("bash");
  const ids = codeLanguages.map((l) => l.id).filter(Boolean);
  const missing: string[] = [];
  for (const id of ids) await loadLanguage(id).catch(() => missing.push(id));
  expect(missing).toEqual([]);
});
