import {
  type Command,
  deleteBackward,
  enter,
  type Extension,
  indent,
  inputRule,
  isActive,
  nodeSpecs,
  outdent,
  plugins,
  Prec,
  union,
} from "@editor-components/core";
import { isInCode, pasteOneLine, sameFor } from "@editor-components/core/internal";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { exitCode } from "prosemirror-commands";
import { InputRule } from "prosemirror-inputrules";
import type { Attrs } from "prosemirror-model";
import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import {
  codeBlockToParagraph,
  deleteCodeBlock,
  deleteCodeBlockAt,
  exitCodeBlock,
  indentCode,
  indentCodeWith,
  leaveCodeAfterBlankLines,
  leaveCodeAfterFence,
  leaveCodeBelow,
  makeCodeBlock,
  newlineKeepingIndent,
  outdentCode,
  outdentCodeWith,
  setCodeBlock,
  toggleCodeWrap,
  toggleCodeWrapAt,
  indentCodeLines,
  setCodeLanguage,
  setCodeWrap,
} from "./commands";
import { normalizeCodeLanguage, codeLanguages, codeLanguageLabel } from "./languages";
import { closeCodeLanguageMenu, languageMenuPlugin, openCodeLanguageMenu, openCodeLanguageMenuAt } from "./menu";
import {
  codeCaptionSpec,
  codeFigureSpec,
  deleteCodeCaptionBackward,
  exitCodeCaption,
  exitCodeFigure,
  leaveCaptionToCode,
  leaveCodeCaption,
  toggleCodeCaption,
  toggleCodeCaptionAt,
  toggleSelectedCodeCaption,
  setCodeCaption,
} from "./caption";
import { vscodePastePlugin } from "./paste";
import { codeBlockSpec, codeBlockAttrsOf, targetCodeBlock } from "./schema";
import { codeBlockMarkdown } from "./markdown";
import { leaveCodeOnTripleEnter, leaveCodeOnClosingFence, leaveCodeOnArrowDown } from "./commands";

/**
 * The fence from `start` to `end` goes, and its line becomes a code block. It stays the same block:
 * attributes both types have (a block id, say) are kept, so making it code never makes a new block.
 * With `lineAfter`, a block that ends what holds it gets an empty paragraph after it.
 */
function fenceToCode(state: EditorState, start: number, end: number, attrs: Attrs, lineAfter = false): Transaction | null {
  const type = state.schema.nodes.code_block;
  const $start = state.doc.resolve(start);
  if (!type || isInCode($start) || !$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
  const kept = Object.fromEntries(Object.entries($start.parent.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
  const tr = state.tr.delete(start, end).setBlockType(start, start, type, { ...kept, ...attrs });
  const $code = tr.doc.resolve(start);
  const paragraph = state.schema.nodes.paragraph;
  const last = $code.indexAfter(-1) === $code.node(-1).childCount;
  if (lineAfter && last && paragraph && $code.node(-1).canReplaceWith($code.indexAfter(-1), $code.indexAfter(-1), paragraph)) {
    tr.insert($code.after(), paragraph.create());
  }
  return tr;
}

/** Enter at the end of a line of ```` ```lang ```` makes it a code block in that language. */
const fenceOnEnter =
  (language: (named: string) => string, lineAfter: boolean): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection;
    const match = empty && $from.parentOffset === $from.parent.content.size ? /^```([\w+#.-]*)$/.exec($from.parent.textContent) : null;
    const tr = match && fenceToCode(state, $from.start(), $from.pos, { language: language(match[1] ?? "") }, lineAfter);
    if (!tr) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };

/** Options for `codeBlock`. */
export interface CodeBlockOptions {
  /** The language a new block starts in, when ``` names none: a language, or a function read each time (the last one picked, say). */
  defaultLanguage?: string | (() => string) | undefined;
  /**
   * How code copied from VS Code (its `vscode-editor-data`) comes in: `"code"`, a code block in its
   * language (the default), or `"lines"`, a paragraph a line with its indent kept.
   */
  pasteFromEditor?: "code" | "lines" | undefined;
  /**
   * When ```` ``` ```` makes a block: `"backticks"`, as the third is typed (the default); `"enter"`,
   * on Enter after it, taking the language typed after the fence: ```` ```js ````; or `"space"`, on
   * a space after it as well as on Enter, as a chat box does.
   */
  fenceOn?: "backticks" | "enter" | "space" | undefined;
  /**
   * A block a fence makes at the end of the document (or of what holds it) gets an empty paragraph
   * after it, a line to leave the code for, as some chat boxes have. Leaving the block from the
   * keyboard then moves to that line rather than adding another. Default false.
   */
  lineAfterFence?: boolean | undefined;
  /**
   * What Tab indents code by, and Shift+Tab takes off: two spaces by default, or `"\t"`; null leaves
   * both keys to the page, where Tab moves focus on (and so does `""`).
   */
  indentUnit?: string | null | undefined;
  /**
   * Whether a block can have a caption: the `code_figure` and `code_caption` nodes, ⌘⌥M, and the
   * caption's own Enter, Backspace and Escape. Default true. Pass false for a schema without them.
   */
  captions?: boolean | undefined;
}

// Made once (for each option they take), so the feature added twice adds the same parts.
const languageMenu = plugins.of(languageMenuPlugin());
const vscodePaste = sameFor((pasteFromEditor: NonNullable<CodeBlockOptions["pasteFromEditor"]>) => plugins.of(vscodePastePlugin(pasteFromEditor)));
let madeCaptions: Extension | undefined;

/**
 * Code blocks with a language and an optional caption (a `code_caption` in a `code_figure`), made
 * by ```` ``` ````, with indenting keys and code pasted from VS Code and highlighters keeping its
 * language.
 */
export function codeBlock({
  defaultLanguage = "",
  pasteFromEditor = "code",
  fenceOn = "backticks",
  lineAfterFence = false,
  indentUnit = "  ",
  captions = true,
}: CodeBlockOptions = {}) {
  const language = (named = "") => normalizeCodeLanguage(named || (typeof defaultLanguage === "function" ? defaultLanguage() : defaultLanguage));
  // Named, so a union of this one's names and none keeps them.
  const captionNodes: Extension = captions ? captionParts() : union();
  return union(
    nodeSpecs.of({ code_block: codeBlockSpec }),
    blockWidth({ type: "code_block" }),
    captionNodes,
    !indentUnit ? union() : union(indent.handlers.of(indentCodeWith(indentUnit)), outdent.handlers.of(outdentCodeWith(indentUnit))),
    enter.handlers.of(newlineKeepingIndent),
    deleteBackward.handlers.of(codeBlockToParagraph),
    setCodeBlock.handlers.of(makeCodeBlock),
    exitCodeBlock.handlers.of(exitCode),
    languageMenu,
    fenceOn === "backticks"
      ? inputRule.of(() => new InputRule(/^```$/, (state, _match, start, end) => fenceToCode(state, start, end, { language: language() }, lineAfterFence)))
      : enter.handlers.of(fenceOnEnter(language, lineAfterFence)),
    fenceOn === "space"
      ? inputRule.of(
          () =>
            new InputRule(/^```([\w+#.-]*) $/, (state, match, start, end) =>
              fenceToCode(state, start, end, { language: language(match[1] ?? "") }, lineAfterFence),
            ),
        )
      : union(),
    // Before the editor's own paste handling, so VS Code's text doesn't come in as paragraphs.
    Prec.high(vscodePaste(pasteFromEditor)),
    blockType.of({
      id: "code",
      title: "Code",
      description: "Capture a code snippet.",
      group: "block",
      keywords: ["codeblock", "pre"],
      icon: "codeBlock",
      markdown: "```",
      keys: "Mod-Alt-c",
      node: "code_block",
      turnInto: turnInto((state, dispatch, view) => setBlockTypeKeepingAttrs("code_block", { language: language() })(state, dispatch, view)),
      active: (state) => isActive(state, "code_block"),
    }),
    codeBlock.markdown({ captions }),
  );
}

/** A code block's caption: its nodes, and the keys in and around one. */
function captionParts(): Extension {
  return (madeCaptions ??= union(
    nodeSpecs.of({ code_figure: codeFigureSpec, code_caption: codeCaptionSpec }),
    plugins.of(
      new Plugin({
        props: { handlePaste: (view, _event, slice) => view.state.selection.$from.parent.type.name === "code_caption" && pasteOneLine(view, slice) },
      }),
    ),
    blockWidth({ type: "code_figure" }),
    enter.handlers.of(leaveCodeCaption),
    deleteBackward.handlers.of(deleteCodeCaptionBackward),
    // Before the code's own ⌘Enter, which would leave the code for a line inside the figure.
    Prec.high(exitCodeBlock.handlers.of(exitCodeFigure)),
    toggleCodeCaption.handlers.of(toggleSelectedCodeCaption),
    exitCodeCaption.handlers.of(leaveCaptionToCode),
  ));
}

/**
 * Code blocks as fenced code with their language, ```` ```ts ````, and what else a block keeps after it:
 * `{wrap caption="…"}`. With `captions: false`, a fence's caption is dropped.
 */
codeBlock.markdown = codeBlockMarkdown;

/** A code block's `language` ('' for plain text) and whether its long lines `wrap`. */
codeBlock.attrsOf = codeBlockAttrsOf;

/**
 * A block of code in a language (`attrs.language`, '' for plain text), with no marks. `wrap` says
 * whether long lines wrap or scroll. A caption puts it in a `code_figure` (see `codeFigureSpec`).
 */
codeBlock.spec = codeBlockSpec;

/** The words under a code block, in its figure: plain text, no marks. */
codeBlock.captionSpec = codeCaptionSpec;

/**
 * A code block with a caption under it: `<figure data-node="code_figure">`, the code and then the
 * caption. It is what sits on the page, so it takes the block's width (`layout`). Its sides isolate,
 * so Backspace and Delete never join the code or the caption with what is around them.
 */
codeBlock.figureSpec = codeFigureSpec;

/**
 * Enter on a second blank line at the block's end leaves it, dropping them (`codeBlock.leaveAfterBlankLines`).
 * Above the block's own Enter, which would start a third.
 */
codeBlock.leaveOnTripleEnter = leaveCodeOnTripleEnter;

/** Enter on a last line of only ```` ``` ```` leaves the block, as a closing fence does in Markdown (`codeBlock.leaveAfterFence`). */
codeBlock.leaveOnClosingFence = leaveCodeOnClosingFence;

/** ↓ on the last line of a block that ends the document starts a paragraph after it (`codeBlock.leaveBelow`). */
codeBlock.leaveOnArrowDown = leaveCodeOnArrowDown;

/** Languages a code block's menu offers. Ids are Shiki's and highlight.js's common ones. */
codeBlock.languages = codeLanguages;

/** What a header shows for a language: its label, or the id itself for one not in the list. */
codeBlock.languageLabel = codeLanguageLabel;

/**
 * A language as stored: lower case, with its alias resolved ("TS" is "typescript"), and any run of
 * characters a fence's info string can't hold as one word (a space, a backtick, a `{`) as a hyphen.
 */
codeBlock.normalizeLanguage = normalizeCodeLanguage;

/**
 * The code block a command acts on: the one at `pos` (or the one in the figure at `pos`), or without
 * `pos` the one the selection is in or has selected, its caption and its figure (`code_figure`) included.
 */
codeBlock.target = targetCodeBlock;

// The block's commands. A creator that takes `pos` acts on the block there; its plain form, on the
// selection's (`codeBlock.toggleWrap`, `codeBlock.toggleWrapAt(pos)`).

/** Leave the code for a paragraph after it (after its figure, from a caption): ⌘Enter, a named command. */
codeBlock.exit = exitCodeBlock;

/** Backspace at the very start of a code block: it turns into a paragraph, keeping its text. */
codeBlock.toParagraph = codeBlockToParagraph;

/** Delete the selection's code block, with its caption, putting the cursor in the block that takes its place. */
codeBlock.delete = deleteCodeBlock;

/** Delete the code block at `pos`, as `codeBlock.delete` does the selection's. */
codeBlock.deleteAt = deleteCodeBlockAt;

/** Tab in code: indents two spaces, at the cursor or at the start of each selected line. */
codeBlock.indent = indentCode;

/** Shift+Tab in code: takes up to one indent of two spaces off each line it touches. */
codeBlock.outdent = outdentCode;

/** Enter in code: the next line starts at the same indent as the one it leaves. */
codeBlock.newlineKeepingIndent = newlineKeepingIndent;

/** Enter on a second blank line at the end of a code block: the blank lines go, and a paragraph starts after it. */
codeBlock.leaveAfterBlankLines = leaveCodeAfterBlankLines;

/** Enter on a last line of only ```` ``` ````: the fence goes, and a paragraph starts after the block. */
codeBlock.leaveAfterFence = leaveCodeAfterFence;

/** ↓ on the last line of a code block that ends the document: a paragraph starts after it. */
codeBlock.leaveBelow = leaveCodeBelow;

/** Wrap the long lines of the selection's code block, or let them scroll again. */
codeBlock.toggleWrap = toggleCodeWrap;

/** Wrap the long lines of the code block at `pos`, or let them scroll again. */
codeBlock.toggleWrapAt = toggleCodeWrapAt;

/** Start a caption and go to it, take an empty one away, or go between the code and its caption: ⌘⌥M, a named command. */
codeBlock.toggleCaption = toggleCodeCaption;

/** `codeBlock.toggleCaption` for the code block at `pos`. */
codeBlock.toggleCaptionAt = toggleCodeCaptionAt;

/** Leave a caption for the end of its code: Escape, a named command. */
codeBlock.exitCaption = exitCodeCaption;

/** Open the language menu of the selection's code block. */
codeBlock.openLanguageMenu = openCodeLanguageMenu;

/** Open the language menu of the code block at `pos`. */
codeBlock.openLanguageMenuAt = openCodeLanguageMenuAt;

/** Close the language menu. */
codeBlock.closeLanguageMenu = closeCodeLanguageMenu;

/**
 * Tab in code indents each line the selection touches by `unit` at its start, the caret's line
 * alone when nothing is selected, as a chat box with no editor's Tab does. Bind it on `indent`;
 * `outdentCodeWith(unit)` is its Shift+Tab, as it is `indentCodeWith`'s.
 */
codeBlock.indentLines = indentCodeLines;

/**
 * Make the selected blocks code, in no language: ⌘⌥C. Set one with `codeBlock.setLanguage(language)`.
 * Move its key with `codeBlock.set.keys(keys)`, or take it off with `codeBlock.set.keys([])`.
 */
codeBlock.set = setCodeBlock;

/**
 * Give the code block at `pos` (or the selection's) a caption, or take it away with null. A new
 * caption, which wraps the block in a figure, takes the cursor; the figure takes over the block's
 * width, and gives it back when the caption goes. The code is wrapped and lifted in place, as
 * prosemirror-transform's `wrap` and `lift` do, so positions in it (a comment, another peer's
 * cursor) stay. Fails when the caption is already that, or there is none to take away.
 */
codeBlock.setCaption = setCodeCaption;

/** Set the language of the code block at `pos`, or the selection's. Fails when it has that language. */
codeBlock.setLanguage = setCodeLanguage;

/** Whether the long lines of the code block at `pos` (or the selection's) wrap or scroll. Fails when they already do. */
codeBlock.setWrap = setCodeWrap;
