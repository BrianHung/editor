import {
  defineInputRule,
  defineKeymap,
  defineNodes,
  definePlugin,
  deleteBackward,
  enter,
  indent,
  isActive,
  outdent,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { blockTypes, turnInto } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { exitCode } from "prosemirror-commands";
import { InputRule } from "prosemirror-inputrules";
import type { Attrs, NodeType } from "prosemirror-model";
import { codeBlockToParagraph, indentCode, leaveAfterBlankLines, newlineKeepingIndent, outdentCode, setCodeBlock } from "./commands";
import { normalizeLanguage } from "./languages";
import { languageMenuPlugin } from "./menu";
import { codeCaption, codeFigure, deleteCodeCaptionBackward, exitCodeFigure, leaveCaptionToCode, leaveCodeCaption, toggleCodeCaption } from "./caption";
import { vscodePastePlugin } from "./paste";
import { codeBlock } from "./schema";

export { codeCaption, codeCaptionOf, codeFigure, setCodeCaption, toggleCodeCaption, toggleCodeCaptionAt } from "./caption";
export { codeBlock, codeLanguageOf } from "./schema";

export {
  codeBlockToParagraph,
  deleteCodeBlock,
  deleteCodeBlockAt,
  indentCode,
  leaveAfterBlankLines,
  newlineKeepingIndent,
  outdentCode,
  setCodeBlock,
  setCodeLanguage,
} from "./commands";
export { CODE_LANGUAGES, type CodeLanguage, languageLabel, normalizeLanguage } from "./languages";
export { closeCodeLanguageMenu, codeLanguageMenuOf, openCodeLanguageMenu, openCodeLanguageMenuAt } from "./menu";
export { setCodeWrap, toggleCodeWrap, toggleCodeWrapAt } from "./options";

/**
 * The line becomes a code block. It stays the same block: attributes both types have (a block id,
 * say) are kept, so making it code never makes a new block.
 */
function codeRule(pattern: RegExp, type: NodeType, attrsOf: () => Attrs) {
  return new InputRule(pattern, (state, _match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.parent.type.spec.code) return null;
    if (!$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
    const kept = Object.fromEntries(Object.entries($start.parent.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
    return state.tr.delete(start, end).setBlockType(start, start, type, { ...kept, ...attrsOf() });
  });
}

/** Options for `defineCodeBlock`. */
export interface CodeBlockOptions {
  /** The language a new block starts in, when ``` names none: a language, or a function read each time (the last one picked, say). */
  defaultLanguage?: string | (() => string);
  /** Enter on a second blank line at the block's end leaves it (`leaveAfterBlankLines`). Default false: Enter is always a new line. */
  leaveOnBlankLines?: boolean;
  /**
   * Whether a block can have a caption: the `code_figure` and `code_caption` nodes, ⌘⌥M, and the
   * caption's own Enter, Backspace and Escape. Default true. Pass false for a schema without them,
   * with `defineCodeBlockMarkdown({ captions: false })`.
   */
  captions?: boolean;
}

/**
 * Code blocks with a language. ```` ``` ```` makes one, at once, in `defaultLanguage`. Tab and
 * Shift+Tab indent, Enter keeps the line's indent, Backspace at the start makes it a paragraph,
 * ⌘Enter leaves it (and, with `leaveOnBlankLines`, Enter on a second blank line at its end), ⌘⌥C
 * makes one, and ⌘⌥M goes to its caption, starting one: a `code_caption` under the code, the two in
 * a `code_figure`. In a caption, Enter goes on to a line after the figure, Escape goes back to the
 * code, and Backspace in an empty one takes it away. Long lines scroll unless the block wraps them
 * (`toggleCodeWrap`). Code pasted from VS Code comes in as a block in its language, and GitHub's,
 * GitLab's and highlighters' HTML keep theirs. No highlighting. On a page, a block can sit wider
 * than the text column (`setBlockWidth("wide" | "full", pos)`). With `captions: false`, a block has no
 * caption, and the schema has neither caption node.
 */
export function defineCodeBlock({ defaultLanguage = "", leaveOnBlankLines = false, captions = true }: CodeBlockOptions = {}) {
  const language = () => normalizeLanguage(typeof defaultLanguage === "function" ? defaultLanguage() : defaultLanguage);
  return union(
    defineNodes({ code_block: codeBlock }),
    defineBlockWidth({ type: "code_block" }),
    captions ? defineCaptions() : union(),
    indent.handler(indentCode),
    outdent.handler(outdentCode),
    leaveOnBlankLines ? enter.handler(leaveAfterBlankLines) : union(),
    enter.handler(newlineKeepingIndent),
    deleteBackward.handler(codeBlockToParagraph),
    defineKeymap({ "Mod-Enter": exitCode, "Mod-Alt-c": setCodeBlock }),
    definePlugin(languageMenuPlugin()),
    defineInputRule(({ schema }) => {
      const type = schema.nodes.code_block;
      return type ? codeRule(/^```$/, type, () => ({ language: language() })) : [];
    }),
    // Before the editor's own paste handling, so VS Code's text doesn't come in as paragraphs.
    withPriority(definePlugin(vscodePastePlugin()), Priority.high),
    blockTypes.of({
      id: "code",
      title: "Code",
      description: "Capture a code snippet.",
      group: "block",
      keywords: ["codeblock", "pre"],
      icon: "codeBlock",
      markdown: "```",
      keys: "Mod-Alt-c",
      node: "code_block",
      turnInto: turnInto(setCodeBlock),
      isActive: (state) => isActive(state, "code_block"),
    }),
  );
}

/** A code block's caption: its nodes, and the keys in and around one. */
function defineCaptions() {
  return union(
    defineNodes({ code_figure: codeFigure, code_caption: codeCaption }),
    defineBlockWidth({ type: "code_figure" }),
    enter.handler(leaveCodeCaption),
    deleteBackward.handler(deleteCodeCaptionBackward),
    // Before the code's own ⌘Enter, which would leave the code for a line inside the figure.
    withPriority(defineKeymap({ "Mod-Enter": exitCodeFigure, "Mod-Alt-m": toggleCodeCaption, Escape: leaveCaptionToCode }), Priority.high),
  );
}
