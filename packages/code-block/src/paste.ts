import { isInCode, textSlice } from "@editor-components/core";
import type { PastedBlockParser } from "@editor-components/extensions/clipboard";
import { Plugin, PluginKey } from "prosemirror-state";
import { normalizeCodeLanguage } from "./languages";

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
        // A fragment of one line (a name) pasted into text is text: only lines are code.
        if (!text.includes("\n") && $from.parent.isTextblock && $from.parent.content.size > 0) return false;
        if (as === "lines" && view.state.schema.nodes.paragraph) {
          // Marked as ProseMirror marks its own pastes, for what listens for them.
          const tr = view.state.tr.replaceSelection(textSlice(view.state.schema, text)).setMeta("paste", true).setMeta("uiEvent", "paste");
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        // In place of the textblock, or after it where the paste splits it (a list item's first block is its paragraph).
        // Over a selected block or the whole document, there is no textblock to stand in for.
        if ($from.parent.isTextblock) {
          const parent = $from.node(-1);
          const index = $from.index(-1);
          if (!parent.canReplaceWith(index, index + 1, type) && !parent.canReplaceWith(index + 1, index + 1, type)) return false;
        }
        const block = type.create({ language: normalizeCodeLanguage(mode) }, view.state.schema.text(text));
        view.dispatch(view.state.tr.replaceSelectionWith(block).scrollIntoView());
        return true;
      },
    },
  });

/** Notion's names for code languages, as ids (`"Plain Text"` is none). */
const notionLanguage = (name: string) => {
  const id = name.trim().toLowerCase();
  return id === "plain text" ? "" : id.replace(/\s+/g, "-");
};

/** Notion's code block, in its language. */
export const notionCode: PastedBlockParser<"notion"> = {
  source: "notion",
  type: "code",
  toHTML(b, ctx) {
    const language = notionLanguage(ctx.text(b, "language"));
    return [ctx.el("pre", language ? { "data-language": language } : {}, ctx.el("code", {}, ctx.text(b, "title")))];
  },
};
