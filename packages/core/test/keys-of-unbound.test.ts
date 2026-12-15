import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { ariaKeyShortcuts, createState, defineCommand, defineKeymap, defineNodes, keysOf, Priority, union, withPriority } from "../src";

const base = defineNodes({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

// A higher keymap's `null` takes the key from every lower keymap (facets.keymaps), so the command no
// longer runs on it, and `keysOf` doesn't name it: no `aria-keyshortcuts` filled from it (toolbar, a
// fold's arrow, a to-do's line) announces a key that does nothing.
test("keysOf leaves out a key a higher keymap unbound with null", () => {
  let ran = 0;
  const toggle = defineCommand({ name: "toggle", keys: ["Mod-Enter"], fallback: () => (ran++, true) });
  const state = createState(union(base, toggle.keymap, withPriority(defineKeymap({ "Mod-Enter": null }), Priority.highest)));
  const view = new EditorView(document.createElement("div"), { state });
  view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, metaKey: true })));
  view.destroy();
  expect(ran).toBe(0);
  expect(ariaKeyShortcuts(keysOf(state, toggle))).toBe("");
});
