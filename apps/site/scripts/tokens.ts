// The design tokens, read from @editor-components/react's tokens.css: each `--editor-*` token set on
// `:root`, its light and dark defaults, and the comment above its group, by family (the name's
// second word: `--editor-menu-*` is the menu's; families of one or two are the text's).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../packages/react/src/styles/tokens.css", import.meta.url));

const code = (text: string) => `\`${text.replace(/`/g, "'")}\``;

/** Each family's rows: the token, its default (light, then dark when they differ) and what it styles. */
export function tokenTables(): Record<string, string[][]> {
  const css = readFileSync(file, "utf8");
  const start = css.indexOf(":where(:root) {");
  if (start < 0) throw new Error("tokens.css: no :where(:root) block");
  const body = css.slice(start, css.indexOf("\n  }", start));
  const families: Record<string, string[][]> = {};
  let note = "";
  for (const m of body.matchAll(/\/\*([\s\S]*?)\*\/|(--editor-[\w-]+):\s*([^;]+);/g)) {
    if (m[1] !== undefined) {
      const comment = m[1].replace(/\s+/g, " ").trim();
      // "Unset, with a fallback: …" names tokens with no default; they get a row of their own.
      const at = comment.search(/\bUnset\b/);
      note = at < 0 ? comment : comment.slice(0, at).trim();
      if (at >= 0) {
        const unset = comment.slice(at);
        const names = [...new Set(unset.match(/(?<!to )--editor-[\w-]+/g) ?? [])];
        const family = names[0]?.split("-")[3] ?? "editor";
        if (names.length) (families[family] ??= []).push([names.map(code).join(", "), "unset", unset]);
      }
      continue;
    }
    const [, , name = "", value = ""] = m;
    const pair = /^light-dark\((.*),\s*([^,]+)\)$/.exec(value.trim());
    const fallback = pair ? `${code(pair[1] ?? "")} / ${code(pair[2] ?? "")}` : code(value.trim());
    const family = name.split("-")[3] ?? "editor";
    (families[family] ??= []).push([code(name), fallback, note]);
    // A group's comment describes the first of its tokens; the rest are its neighbours.
    note = "";
  }
  // Families of one or two tokens (`--editor-foreground`, `--editor-h1-size`) are the text's.
  const grouped: Record<string, string[][]> = { text: [] };
  for (const [family, rows] of Object.entries(families)) {
    if (rows.length < 3) grouped.text?.push(...rows);
    else grouped[family] = rows;
  }
  return grouped;
}
