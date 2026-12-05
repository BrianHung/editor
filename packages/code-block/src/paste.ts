import { Plugin, PluginKey } from "prosemirror-state";
import { normalizeLanguage } from "./languages";

/** One key for every copy, so an editor given code blocks twice keeps one paste handler. */
const key = new PluginKey("code-block-vscode-paste");

/**
 * Code copied from VS Code pastes as a code block in its language. VS Code puts the language on the
 * clipboard as `vscode-editor-data`; pasted inside code, it is plain text as usual.
 */
export const vscodePastePlugin = () =>
  new Plugin({
    key,
    props: {
      handlePaste(view, event) {
        const data = event.clipboardData;
        const type = view.state.schema.nodes.code_block;
        if (!data || !type || view.state.selection.$from.parent.type.spec.code) return false;
        let mode: unknown;
        try {
          mode = JSON.parse(data.getData("vscode-editor-data") || "null")?.mode;
        } catch {
          return false;
        }
        if (typeof mode !== "string") return false;
        // Line endings as ProseMirror keeps them in code.
        const text = data.getData("text/plain").replace(/\r\n?/g, "\n");
        if (!text) return false;
        const block = type.create({ language: normalizeLanguage(mode) }, view.state.schema.text(text));
        view.dispatch(view.state.tr.replaceSelectionWith(block).scrollIntoView());
        return true;
      },
    },
  });
