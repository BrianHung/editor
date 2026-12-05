import { defineInputRule, defineKeymap, defineNodes, setBlockType, union } from "@editor-components/core";
import { exitCode } from "prosemirror-commands";
import type { Command, EditorState } from "prosemirror-state";
import { textblockRule } from "../utils/rules";

const INDENT = "  ";

/** Where each line the selection touches starts, as positions in the document; null outside code. */
function lineStarts(state: EditorState): number[] | null {
  const { $from, $to, to } = state.selection;
  if (!$from.parent.type.spec.code || !$from.sameParent($to)) return null;
  const text = $from.parent.textContent;
  const start = $from.start();
  const first = $from.parentOffset === 0 ? 0 : text.lastIndexOf("\n", $from.parentOffset - 1) + 1;
  const starts = [start + first];
  // A line counts once the selection reaches into it: one that ends just after a line break leaves
  // the next line alone, as in VS Code.
  for (let i = text.indexOf("\n", $from.parentOffset); i !== -1 && start + i + 1 < to; i = text.indexOf("\n", i + 1)) {
    starts.push(start + i + 1);
  }
  return starts;
}

/**
 * Tab in code indents two spaces: at the cursor when nothing is selected, or at the start of each
 * selected line. Shift+Tab takes up to one indent off each line it touches.
 */
const indent: Command = (state, dispatch) => {
  const starts = lineStarts(state);
  if (!starts) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  if (state.selection.empty) tr.insertText(INDENT);
  else for (const at of starts.reverse()) tr.insertText(INDENT, at);
  dispatch(tr.scrollIntoView());
  return true;
};
const outdent: Command = (state, dispatch) => {
  const starts = lineStarts(state);
  if (!starts) return false;
  const tr = state.tr;
  for (const at of starts.reverse()) {
    const spaces = /^ {1,2}/.exec(state.doc.textBetween(at, Math.min(at + INDENT.length, state.selection.$from.end())))?.[0].length ?? 0;
    if (spaces) tr.delete(at, at + spaces);
  }
  // Shift+Tab is taken in code even with nothing to take off, so focus stays on the page.
  if (tr.docChanged) dispatch?.(tr.scrollIntoView());
  return true;
};

export interface CodeBlockOptions {
  /** The language a new block starts in (Notion starts in the one last picked). */
  defaultLanguage?: () => string;
}

/** Make the selected blocks code, in `language` (none by default). */
export const setCodeBlock = (attrs?: { language: string }) => setBlockType("code_block", attrs);

/**
 * Code blocks with a language: ```` ``` ```` as you type, Tab and Shift+Tab indent, ⌘Enter leaves
 * the block, ⌘⌥C makes one. The language is an attribute (`data-language`); there is no highlighting.
 */
export function defineCodeBlock({ defaultLanguage = () => "" }: CodeBlockOptions = {}) {
  return union(
    defineNodes({
      code_block: {
        attrs: { language: { default: "", validate: "string" } },
        content: "text*",
        marks: "",
        group: "block",
        code: true,
        defining: true,
        parseDOM: [
          {
            tag: "pre",
            preserveWhitespace: "full",
            getAttrs: (dom) => ({ language: dom.dataset.language ?? dom.querySelector("code")?.className.match(/language-(\S+)/)?.[1] ?? "" }),
          },
        ],
        toDOM: (node) => ["pre", node.attrs.language ? { "data-language": node.attrs.language } : {}, ["code", 0]],
      },
    }),
    defineKeymap({ Tab: indent, "Shift-Tab": outdent, "Mod-Enter": exitCode, "Mod-Alt-c": setCodeBlock() }),
    defineInputRule(({ schema }) => textblockRule(/^```$/, schema.nodes.code_block!, () => ({ language: defaultLanguage() }))),
  );
}
