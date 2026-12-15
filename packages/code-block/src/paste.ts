import { isInCode, textSlice } from "@editor-components/core";
import type { Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { Plugin, PluginKey } from "prosemirror-state";
import { normalizeLanguage } from "./languages";

/** One key for every copy, so an editor given code blocks twice keeps one paste handler. */
const key = new PluginKey("code-block-vscode-paste");

/**
 * Code copied from VS Code pastes as a code block in its language, or with `"lines"`, a paragraph a
 * line with its indent, as a chat box that keeps code as text takes it. VS Code puts the language on
 * the clipboard as `vscode-editor-data`; pasted inside code, it is plain text as usual.
 */
export const vscodePastePlugin = (as: "code" | "lines" = "code") =>
  new Plugin({
    key,
    props: {
      handlePaste(view, event) {
        const data = event.clipboardData;
        const type = view.state.schema.nodes.code_block;
        if (!data || !type || isInCode(view.state.selection.$from)) return false;
        let mode: unknown;
        try {
          mode = JSON.parse(data.getData("vscode-editor-data") || "null")?.mode;
        } catch {
          return false;
        }
        if (typeof mode !== "string") return false;
        // Line endings as ProseMirror keeps them in code.
        const text = data.getData("text/plain").replace(/\r\n?/g, "\n");
        // In a caption, which a code block can't stand beside or split (an image's isolating one), the
        // default paste puts the text in as one line.
        const { $from } = view.state.selection;
        if (!text || $from.parent.type.spec.isolating) return false;
        if (as === "lines" && view.state.schema.nodes.paragraph) {
          // Marked as ProseMirror marks its own pastes, for what listens for them.
          const tr = view.state.tr.replaceSelection(textSlice(view.state.schema, text)).setMeta("paste", true).setMeta("uiEvent", "paste");
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        if (!$from.node(-1).canReplaceWith($from.index(-1), $from.index(-1) + 1, type)) return false;
        const block = type.create({ language: normalizeLanguage(mode) }, view.state.schema.text(text));
        view.dispatch(view.state.tr.replaceSelectionWith(block).scrollIntoView());
        return true;
      },
    },
  });

/**
 * Paste `slice` as one line of its text, for a caption: blocks pasted in it would carry its tail
 * out as paragraphs. False when the slice is inline already, which pastes as it is.
 */
export function pasteOneLine(view: EditorView, slice: Slice): boolean {
  if (!slice.content.firstChild?.isBlock) return false;
  const line = slice.content.textBetween(0, slice.content.size, "\n").trim().replace(/\s*\n\s*/g, " ");
  const tr = line ? view.state.tr.insertText(line) : view.state.tr.deleteSelection();
  view.dispatch(tr.setMeta("paste", true).setMeta("uiEvent", "paste").scrollIntoView());
  return true;
}
