import { defineInputRule, defineKeymap, defineNodes, setBlockType, union } from "@editor-components/core";
import { exitCode } from "prosemirror-commands";
import type { Command } from "prosemirror-state";
import { textblockRule } from "../utils/rules";

const INDENT = "  ";

/** Tab in code indents (two spaces); Shift+Tab takes one indent off the line. */
const indent: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.parent.type.spec.code || !$from.sameParent($to)) return false;
  dispatch?.(state.tr.insertText(INDENT).scrollIntoView());
  return true;
};
const outdent: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if (!$from.parent.type.spec.code) return false;
  const text = $from.parent.textContent;
  const lineStart = text.lastIndexOf("\n", $from.parentOffset - 1) + 1;
  const spaces = /^ {1,2}/.exec(text.slice(lineStart))?.[0].length ?? 0;
  if (spaces) dispatch?.(state.tr.delete($from.start() + lineStart, $from.start() + lineStart + spaces));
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
 * the block. Highlighting is its own extension (`defineCodeBlockHighlight`), so plain code costs nothing.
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
    defineKeymap({ Tab: indent, "Shift-Tab": outdent, "Mod-Enter": exitCode, "Mod-Alt-c": setBlockType("code_block") }),
    defineInputRule(({ schema }) => textblockRule(/^```$/, schema.nodes.code_block!, () => ({ language: defaultLanguage() }))),
  );
}
