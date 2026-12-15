import { defineBasicExtension } from "@editor-components/basic";
import { createState, defineCompartment, union } from "@editor-components/core";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { cssVariablesTheme, defineCodeHighlights } from "../src";

type Deco = Decoration & { type: { attrs: Record<string, string> } };
const styles = (state: EditorState) =>
  state.plugins
    .flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? [])
    .map((d) => (d as Deco).type.attrs.style ?? "")
    .filter(Boolean);
const content = { type: "doc", content: [{ type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text: "const a = 1;" }] }] };

test("defineCodeHighlights reconfigured in a compartment with other options (a theme) highlights with them", () => {
  const slot = defineCompartment();
  const state = createState(union(defineBasicExtension(), slot.of(defineCodeHighlights({ highlights }))), { content });
  expect(styles(state).some((s) => s.includes("var(--editor-code-"))).toBe(false);
  const swapped = slot.reconfigure(state, defineCodeHighlights({ highlights, options: { theme: cssVariablesTheme } }));
  // Even after an edit to the code, which redraws its lines.
  const edited = swapped.apply(swapped.tr.insertText(" ", swapped.doc.content.size - 1));
  // What a state made with the new options draws.
  const fresh = createState(union(defineBasicExtension(), defineCodeHighlights({ highlights, options: { theme: cssVariablesTheme } })), {
    content: edited.doc.toJSON(),
  });
  expect(styles(fresh).some((s) => s.includes("var(--editor-code-"))).toBe(true);
  // Observed: the old theme's colours stay, and new lines are drawn with the old theme too.
  expect(styles(edited).some((s) => s.includes("var(--editor-code-"))).toBe(true);
  expect(styles(edited).sort()).toEqual(styles(fresh).sort());
});
