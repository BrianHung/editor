import {
  blockTypes,
  defineBlockWidth,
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
  turnInto,
  union,
  withPriority,
} from "@editor-components/core";
import { exitCode } from "prosemirror-commands";
import { InputRule } from "prosemirror-inputrules";
import type { Attrs, NodeType } from "prosemirror-model";
import { codeBlockToParagraph, indentCode, leaveAfterBlankLines, newlineKeepingIndent, outdentCode, setCodeBlock } from "./commands";
import { normalizeLanguage } from "./languages";
import { languageMenuPlugin } from "./menu";
import { captionFocusPlugin, toggleCodeCaption } from "./options";
import { vscodePastePlugin } from "./paste";
import { codeBlock } from "./schema";

export { codeBlock, codeCaptionOf, codeLanguageOf } from "./schema";

export {
  codeBlockToParagraph,
  deleteCodeBlock,
  indentCode,
  leaveAfterBlankLines,
  newlineKeepingIndent,
  outdentCode,
  setCodeBlock,
  setCodeLanguage,
} from "./commands";
export { CODE_LANGUAGES, type CodeLanguage, languageLabel, normalizeLanguage } from "./languages";
export { closeCodeLanguageMenu, codeLanguageMenuOf, openCodeLanguageMenu } from "./menu";
export { setCodeCaption, setCodeWrap, toggleCodeCaption, toggleCodeWrap } from "./options";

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
  /** Enter on a second blank line at the block's end leaves it (`leaveAfterBlankLines()`). Default false: Enter is always a new line. */
  leaveOnBlankLines?: boolean;
}

/**
 * Code blocks with a language. ```` ``` ```` makes one, at once, in `defaultLanguage`. Tab and
 * Shift+Tab indent, Enter keeps the line's indent, Backspace at the start makes it a paragraph,
 * ⌘Enter leaves it (and, with `leaveOnBlankLines`, Enter on a second blank line at its end), ⌘⌥C
 * makes one, and ⌘⌥M goes to its caption. Long lines scroll unless the block wraps them
 * (`toggleCodeWrap`). Code pasted from VS Code comes in as a block in its language, and GitHub's,
 * GitLab's and highlighters' HTML keep theirs. No highlighting. On a page, a block can sit wider
 * than the text column (`setBlockWidth("wide" | "full", pos)`).
 */
export function defineCodeBlock({ defaultLanguage = "", leaveOnBlankLines = false }: CodeBlockOptions = {}) {
  const language = () => normalizeLanguage(typeof defaultLanguage === "function" ? defaultLanguage() : defaultLanguage);
  return union(
    defineNodes({ code_block: codeBlock }),
    defineBlockWidth({ type: "code_block" }),
    indent.handler(indentCode()),
    outdent.handler(outdentCode()),
    leaveOnBlankLines ? enter.handler(leaveAfterBlankLines()) : union(),
    enter.handler(newlineKeepingIndent()),
    deleteBackward.handler(codeBlockToParagraph()),
    defineKeymap({
      "Mod-Enter": exitCode,
      "Mod-Alt-c": setCodeBlock(),
      "Mod-Alt-m": toggleCodeCaption(),
    }),
    definePlugin(captionFocusPlugin()),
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
      turnInto: turnInto(setCodeBlock()),
      isActive: (state) => isActive(state, "code_block"),
    }),
  );
}
