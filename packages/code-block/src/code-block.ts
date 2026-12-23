import {
  Command,
  deleteBackward,
  enter,
  type Extension,
  indent,
  inputRule,
  isActive,
  nodeSpecs,
  outdent,
  plugin,
  Prec,
  union,
  keymap,
  StateEffect,
  attrsReader,
  isInCode,
  pasteOneLine,
  sameFor,
  insertParagraph,
  changedMapping,
  mapPosOrNull,
  skipHistory,
  textSlice,
} from "@editor-components/core";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { exitCode } from "prosemirror-commands";
import { InputRule } from "prosemirror-inputrules";
import { type Attrs, Fragment, type ResolvedPos, Slice, type Node, type AttributeSpec, type NodeSpec, type Schema, type TagParseRule } from "prosemirror-model";
import { type EditorState, Plugin, type Transaction, Selection, TextSelection, PluginKey } from "prosemirror-state";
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
  figureAround,
} from "./caption";
import { ReplaceAroundStep } from "prosemirror-transform";
import { formatAttrs, type MarkdownItPlugin, type MarkdownSerializerState, markdownRule, parseAttrs, type Token } from "@editor-components/markdown/rules";

/** A language a code block can be in: its id ('' for plain text) and the name shown for it. */
export interface CodeLanguage {
  id: string;
  label: string;
}

const codeLanguages: readonly CodeLanguage[] = [
  { id: "", label: "Plain text" },
  { id: "bash", label: "Shell" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "csharp", label: "C#" },
  { id: "css", label: "CSS" },
  { id: "diff", label: "Diff" },
  { id: "go", label: "Go" },
  { id: "graphql", label: "GraphQL" },
  { id: "html", label: "HTML" },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript" },
  { id: "json", label: "JSON" },
  { id: "jsx", label: "JSX" },
  { id: "kotlin", label: "Kotlin" },
  { id: "latex", label: "LaTeX" },
  { id: "markdown", label: "Markdown" },
  { id: "mermaid", label: "Mermaid" },
  { id: "php", label: "PHP" },
  { id: "python", label: "Python" },
  { id: "ruby", label: "Ruby" },
  { id: "rust", label: "Rust" },
  { id: "sql", label: "SQL" },
  { id: "swift", label: "Swift" },
  { id: "toml", label: "TOML" },
  { id: "tsx", label: "TSX" },
  { id: "typescript", label: "TypeScript" },
  { id: "xml", label: "XML" },
  { id: "yaml", label: "YAML" },
];

/** Short names people write after ``` (```ts, ```sh), and VS Code's mode names. */
const ALIASES = new Map<string, string>([
  ["ts", "typescript"],
  ["typescriptreact", "tsx"],
  ["js", "javascript"],
  ["javascriptreact", "jsx"],
  ["sh", "bash"],
  ["shell", "bash"],
  ["shellscript", "bash"],
  ["zsh", "bash"],
  ["py", "python"],
  ["rb", "ruby"],
  ["yml", "yaml"],
  ["md", "markdown"],
  ["c++", "cpp"],
  ["c#", "csharp"],
  ["cs", "csharp"],
  ["golang", "go"],
  ["rs", "rust"],
  ["kt", "kotlin"],
  ["tex", "latex"],
  ["plaintext", ""],
  ["text", ""],
  ["txt", ""],
]);

const normalizeCodeLanguage = (language: string | null | undefined): string => {
  const id = (language ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^\w+#.-]+/g, "-");
  return ALIASES.get(id) ?? id;
};

const codeLanguageLabel = (id: string): string => codeLanguages.find((l) => l.id === id)?.label ?? id;

/**
 * Whether `node` is a code block: `code_block` itself, not any node whose text is code (an equation's
 * `math_block` is that too, and code-block's commands leave it alone).
 */
const isCodeBlock = (node: Node | null | undefined): boolean => node?.type.name === "code_block";

/** The code block at `pos` in `doc`, or null when there is none, `pos` past the end included. */
function codeBlockAt(doc: Node, pos: number): Node | null {
  if (pos < 0 || pos >= doc.content.size) return null;
  const node = doc.nodeAt(pos);
  return isCodeBlock(node) ? node : null;
}

export function targetCodeBlock(state: EditorState, pos?: number): { pos: number; node: Node } | null {
  if (pos !== undefined) {
    if (pos >= 0 && pos < state.doc.content.size && state.doc.nodeAt(pos)?.type.name === "code_figure") pos++;
    const node = codeBlockAt(state.doc, pos);
    return node ? { pos, node } : null;
  }
  const { $from, from, to } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (isCodeBlock(node)) return targetCodeBlock(state, $from.before(depth));
    if (node.type.name === "code_figure") return targetCodeBlock(state, $from.before(depth) + 1);
  }
  const node = $from.nodeAfter;
  return node && from + node.nodeSize === to ? targetCodeBlock(state, from) : null;
}

/** The language a class names: `language-ts`, `lang-ts`, or GitHub's `highlight-source-ts`. */
const languageInClass = (className: string) => /(?:^|\s)(?:language-|lang-|highlight-source-)([\w+#.-]+)/.exec(className)?.[1];

/**
 * The code in a `<pre>`: its text, a line break for each `<br>`, and one between block elements,
 * which some sites draw each line in (`<div>a</div><div>b</div>`).
 */
function codeText(pre: globalThis.Node): string {
  let text = "";
  // A block element ended: text after it starts a line.
  let ended = false;
  const read = (parent: globalThis.Node) => {
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) {
        if (ended && text && !text.endsWith("\n")) text += "\n";
        ended = false;
        text += child.nodeValue ?? "";
      } else if (child.nodeName === "BR") {
        text += "\n";
        ended = false;
      } else {
        const block = /^(?:DIV|P|LI|TR)$/.test(child.nodeName);
        if (block && text && !text.endsWith("\n")) text += "\n";
        read(child);
        if (block) ended = true;
      }
    }
  };
  read(pre);
  return text;
}

const codeContent = (dom: globalThis.Node, schema: Schema) => {
  const text = codeText(dom);
  return text ? Fragment.from(schema.text(text)) : Fragment.empty;
};

const code = (attrs: (dom: HTMLElement) => string | undefined | false, rule: Omit<TagParseRule, "getAttrs">): TagParseRule => ({
  preserveWhitespace: "full",
  ...rule,
  getAttrs: (dom) => {
    const language = attrs(dom);
    if (language === false) return false;
    // Ours also keep whether lines wrap.
    return { language: normalizeCodeLanguage(language), wrap: dom.hasAttribute("data-wrap") };
  },
});

/** Code from the places people copy it, its language kept: ours, GitLab, GitHub, and any `language-*` class. */
const parseDOM: TagParseRule[] = [
  code((dom) => dom.dataset.language, { tag: "pre[data-language]", getContent: codeContent }),
  // GitLab: <pre class="code highlight" lang="ts">
  code((dom) => dom.getAttribute("lang") ?? undefined, { tag: "pre.code.highlight[lang]", getContent: codeContent }),
  // GitHub: <div class="highlight highlight-source-ts"><pre>
  code((dom) => languageInClass(dom.className) ?? false, { tag: "div.highlight", contentElement: (dom) => dom.querySelector("pre") ?? dom }),
  // Prism, highlight.js, Shiki, Markdown renderers: <pre><code class="language-ts">
  code((dom) => languageInClass(dom.querySelector("[class*=lang-], [class*=language-]")?.className ?? "") ?? languageInClass(dom.className) ?? "", {
    tag: "pre",
    getContent: codeContent,
  }),
];

const codeBlockAttrs = {
  language: { default: "", validate: "string" },
  wrap: { default: false, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec>;

const codeBlockAttrsOf = attrsReader(codeBlockAttrs);

const codeBlockSpec: NodeSpec = {
  attrs: codeBlockAttrs,
  content: "text*",
  marks: "",
  group: "block",
  code: true,
  defining: true,
  parseDOM,
  toDOM: (node) => {
    const { language, wrap } = codeBlockAttrsOf(node);
    const attrs: Record<string, string> = {};
    if (language) attrs["data-language"] = language;
    if (wrap) attrs["data-wrap"] = "";
    return ["pre", attrs, ["code", 0]];
  },
};

const INDENT = "  ";

const setCodeBlock = Command.define({ name: "setCodeBlock", keys: ["Mod-Alt-c"], prec: Prec.default });

/** What `codeBlock.set` runs: `codeBlock` adds it as its handler. */
const makeCodeBlock: Command = setBlockTypeKeepingAttrs("code_block");

/**
 * Leave the code for a paragraph after it (after its figure, from a caption): ⌘Enter, ProseMirror's
 * `exitCode`. Move its key with `codeBlock.exit.keys(keys)`, or take it off with `codeBlock.exit.keys([])`.
 */
const exitCodeBlock = Command.define({ name: "exitCodeBlock", keys: ["Mod-Enter"], prec: Prec.default });

const setCodeLanguage =
  (language: string, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    const normal = normalizeCodeLanguage(language);
    if (!block || codeBlockAttrsOf(block.node).language === normal) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "language", normal));
    return true;
  };

/** Where each line the selection touches starts, as positions in the document; null outside code. */
function lineStarts(state: EditorState): number[] | null {
  const { $from, $to, to } = state.selection;
  if (!isCodeBlock($from.parent) || !$from.sameParent($to)) return null;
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

const indentWith =
  (unit: string, atCaret: boolean): Command =>
  (state, dispatch) => {
    const starts = lineStarts(state);
    if (!starts) return false;
    if (dispatch) {
      const tr = state.tr;
      if (atCaret && state.selection.empty) tr.insertText(unit);
      else for (const at of starts.reverse()) tr.insertText(unit, at);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Tab in code indents by `unit`: at the cursor when nothing is selected, or at the start of each selected line. */
const indentCodeWith = (unit: string): Command => indentWith(unit, true);

const indentCodeLines = (unit: string): Command => indentWith(unit, false);

/** Tab in code indents two spaces. */
const indentCode: Command = indentCodeWith(INDENT);

/** Shift+Tab takes up to one indent of `unit` off each line it touches: a tab, or up to as many spaces. */
const outdentCodeWith =
  (unit: string): Command =>
  (state, dispatch) => {
    const starts = lineStarts(state);
    if (!starts) return false;
    const end = state.selection.$from.end();
    const indent = unit === "\t" ? /^\t/ : new RegExp(`^ {1,${unit.length}}`);
    const cuts = starts.map((at) => ({ at, spaces: indent.exec(state.doc.textBetween(at, Math.min(at + unit.length, end)))?.[0].length ?? 0 }));
    // Shift+Tab is taken in code even with nothing to take off, so focus stays on the page.
    if (dispatch && cuts.some((cut) => cut.spaces)) {
      const tr = state.tr;
      for (const { at, spaces } of cuts.reverse()) if (spaces) tr.delete(at, at + spaces);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Shift+Tab takes up to one indent of two spaces off each line it touches. */
const outdentCode: Command = outdentCodeWith(INDENT);

/** Enter in code starts the next line at the same indent as the one it leaves. */
const newlineKeepingIndent: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!isCodeBlock($from.parent) || !$from.sameParent($to)) return false;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const indent = /^[ \t]*/.exec(before.slice(before.lastIndexOf("\n") + 1))?.[0] ?? "";
  dispatch?.(state.tr.insertText(`\n${indent}`).scrollIntoView());
  return true;
};

/** Where a paragraph after the code block at `$pos` goes: after its figure, when it has a caption. */
const afterCode = ($pos: ResolvedPos) => ($pos.depth > 1 && $pos.node(-1).type.name === "code_figure" ? $pos.after(-1) : $pos.after());

/** Delete the `count` characters before the cursor. */
const dropBefore =
  (count: number): Command =>
  (state, dispatch) => {
    const end = state.selection.from;
    dispatch?.(state.tr.delete(end - count, end));
    return true;
  };

/**
 * A paragraph after the cursor's code block, read from the state it is given: earlier steps moved the
 * block's end. An empty one already there takes the caret instead, as the line a fence leaves does.
 */
const paragraphAfter: Command = (state, dispatch, view) => {
  const after = afterCode(state.selection.$from);
  const next = state.doc.resolve(after).nodeAfter;
  if (next?.type.name !== "paragraph" || next.content.size > 0) return insertParagraph(after)(state, dispatch, view);
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, after + 1)).scrollIntoView());
  return true;
};

/** Leave the code block from its end, dropping the `count` characters before the cursor, for a paragraph after it. */
const leaveDropping = (count: number): Command => Command.sequence(dropBefore(count), paragraphAfter);

/** The code block the cursor is at the end of, or null. */
function atCodeEnd(state: EditorState) {
  const { $from, empty } = state.selection;
  return empty && isCodeBlock($from.parent) && $from.parentOffset === $from.parent.content.size ? $from.parent : null;
}

/**
 * Enter on a second blank line at the end of a code block leaves it: the blank lines go, and a
 * paragraph starts after the block (after its figure, when it has a caption).
 */
const leaveCodeAfterBlankLines: Command = (state, dispatch, view) => {
  // Blank as it shows: a new line keeps the indent of the one before.
  const blank = /\n[ \t]*\n[ \t]*$/.exec(atCodeEnd(state)?.textContent ?? "");
  return !!blank && leaveDropping(blank[0].length)(state, dispatch, view);
};

/**
 * Enter on a last line of only ```` ``` ```` leaves the code block, as a closing fence ends one in
 * Markdown: the fence goes, and a paragraph starts after the block, or, in a block that held only
 * the fence, takes its place.
 */
const leaveCodeAfterFence: Command = (state, dispatch, view) => {
  const fence = /(?:^|\n)[ \t]*```$/.exec(atCodeEnd(state)?.textContent ?? "");
  if (!fence) return false;
  return (fence.index === 0 ? Command.sequence(dropBefore(fence[0].length), codeBlockToParagraph) : leaveDropping(fence[0].length))(state, dispatch, view);
};

/**
 * ↓ on the last line of a code block that ends the document starts a paragraph after it: there is
 * nowhere else for the caret to go, and a gap cursor can't follow text.
 */
const leaveCodeBelow: Command = (state, dispatch, view) => {
  const { $head, empty } = state.selection;
  if (!empty || !isCodeBlock($head.parent) || $head.parent.textContent.includes("\n", $head.parentOffset)) return false;
  // The block itself, not its figure: a caption below takes the caret.
  const after = $head.after();
  if (after !== state.doc.content.size || (view && !view.endOfTextblock("down"))) return false;
  return insertParagraph(after)(state, dispatch, view);
};

/**
 * Backspace at the very start of a code block turns it into a paragraph, keeping its text. A
 * captioned block comes out of its figure to do so, its caption, if it has text, the paragraph after.
 */
const codeBlockToParagraph: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  const paragraph = state.schema.nodes.paragraph;
  if (!$cursor || $cursor.parentOffset > 0 || !isCodeBlock($cursor.parent) || !paragraph) return false;
  const code = $cursor.parent;
  const figure = figureAround(state.doc, $cursor.before());
  const { pos, node } = figure ?? { pos: $cursor.before(), node: code };
  const $block = state.doc.resolve(pos);
  if (!$block.parent.canReplaceWith($block.index(), $block.index() + 1, paragraph)) return false;
  if (dispatch) {
    const tr = state.tr;
    if (figure) {
      // The figure, less the code block, which stays as it is (the gap), so text typed in it meanwhile stays.
      const caption = node.lastChild?.content.size ? Fragment.from(paragraph.create(null, node.lastChild.content)) : Fragment.empty;
      tr.step(new ReplaceAroundStep(pos, pos + node.nodeSize, pos + 1, pos + 1 + code.nodeSize, new Slice(caption, 0, 0), 0));
    }
    tr.setBlockType(pos, pos + code.nodeSize, paragraph);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView());
  }
  return true;
};

/** Delete the selection's code block, with its caption, putting the cursor in the block that takes its place. */
const deleteCodeBlock: Command = deleteCode();

/** Delete the code block at `pos`, as `codeBlock.delete` does the selection's. */
const deleteCodeBlockAt = (pos: number): Command => deleteCode(pos);

function deleteCode(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    if (dispatch) {
      // A captioned block goes with its figure, which would otherwise be refilled with an empty one.
      const { pos: at, node } = figureAround(state.doc, block.pos) ?? block;
      const tr = state.tr.delete(at, at + node.nodeSize);
      dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size)))).scrollIntoView());
    }
    return true;
  };
}

const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block || codeBlockAttrsOf(block.node).wrap === wrap) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the long lines of the selection's code block, or let them scroll again. */
const toggleCodeWrap: Command = toggleWrap();

/** Wrap the long lines of the code block at `pos`, or let them scroll again. */
const toggleCodeWrapAt = (pos: number): Command => toggleWrap(pos);

function toggleWrap(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCodeWrap(!codeBlockAttrsOf(block.node).wrap, block.pos)(state, dispatch);
  };
}

/*
 * Ways out of a code block from the keyboard, each beside `codeBlock()`, whose Enter is
 * always a new line: `union(codeBlock(), leaveCodeOnTripleEnter(), leaveCodeOnArrowDown())`.
 */

const leaveCodeOnTripleEnter = (): Extension => Prec.high(enter.handler.of(leaveCodeAfterBlankLines));

const leaveCodeOnClosingFence = (): Extension => Prec.high(enter.handler.of(leaveCodeAfterFence));

const leaveCodeOnArrowDown = (): Extension => keymap.of({ ArrowDown: leaveCodeBelow });

/** Which code block's language menu is open, by position. */
const menuKey = new PluginKey<number | null>("code-language-menu");

/** Open the language menu of the code block at a position, or close it (null). */
const setMenu = StateEffect.define<number | null>({ name: "setMenu", map: mapPosOrNull });

/** The position of the code block whose language menu is open, if any. */
export const codeLanguageMenuOf = (state: EditorState): number | null => menuKey.getState(state) ?? null;

/** Tracks the open language menu, following its block through edits; closes if the block goes. */
const languageMenuPlugin = () =>
  new Plugin<number | null>({
    key: menuKey,
    state: {
      init: () => null,
      apply(tr, open, _old, state) {
        const set = StateEffect.valuesOf(tr, setMenu).at(-1);
        if (set !== undefined) return set;
        if (open === null) return null;
        const mapped = changedMapping(tr).mapResult(open);
        return mapped.deleted || !isCodeBlock(state.doc.nodeAt(mapped.pos)) ? null : mapped.pos;
      },
    },
  });

/** Open the language menu of the selection's code block. */
const openCodeLanguageMenu: Command = openMenu();

/** Open the language menu of the code block at `pos`. */
const openCodeLanguageMenuAt = (pos: number): Command => openMenu(pos);

function openMenu(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (menuKey.getState(state) === undefined || !block) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, setMenu.of(block.pos))));
    return true;
  };
}

/** Close the language menu. */
const closeCodeLanguageMenu: Command = (state, dispatch) => {
  if (codeLanguageMenuOf(state) === null) return false;
  dispatch?.(skipHistory(StateEffect.add(state.tr, setMenu.of(null))));
  return true;
};

/** One key for every copy, so an editor given code blocks twice keeps one paste handler. */
const pasteKey = new PluginKey("code-block-vscode-paste");

/**
 * Code copied from VS Code pastes as a code block in its language, or with `"lines"`, a paragraph a
 * line with its indent, as a chat box that keeps code as text takes it. VS Code puts the language on
 * the clipboard as `vscode-editor-data`; pasted inside code, it is plain text as usual.
 */
const vscodePastePlugin = (as: "code" | "lines" = "code") =>
  new Plugin({
    key: pasteKey,
    props: {
      handlePaste(view, event) {
        const data = event.clipboardData;
        const type = view.state.schema.nodes.code_block;
        if (!data || !type || isInCode(view.state.selection.$from)) return false;
        let mode: unknown;
        try {
          mode = JSON.parse(data.getData("vscode-editor-data") || "null")?.mode;
        } catch {
          // Data another app wrote under VS Code's type that isn't JSON: paste it as any other text.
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

/** A fence longer than any run of backticks in the code, so the code can hold one. */
const fenceFor = (code: string) => "`".repeat(Math.max(3, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));

/** A fenced block's language and attributes from its info string: `ts {wrap preview="code"}`. */
function infoAttrs(token: Token) {
  const info = token.info.trim();
  const attrs = parseAttrs(info);
  return {
    language: normalizeCodeLanguage(/^[^\s{]*/.exec(info)?.[0] ?? ""),
    wrap: "wrap" in attrs,
    // Mermaid's (@editor-components/mermaid): whether the diagram shows its code, its picture or both.
    preview: attrs.preview ?? null,
  };
}

/** Write a code block as a fence, with its caption (when it is in a figure) among its attributes. */
function writeFence(state: MarkdownSerializerState, node: Node, caption: string | null, closing: Node) {
  const code = node.textContent;
  const fence = fenceFor(code);
  const { language, wrap } = codeBlockAttrsOf(node);
  const attrs = formatAttrs({ wrap, caption, preview: node.attrs.preview ?? null });
  const info = [language, attrs].filter(Boolean).join(" ");
  // A bare ```math is GitHub's equation, and reads as one where equations are: code in that language
  // says it is code with an empty attribute list.
  state.write(`${fence}${info === "math" ? "math {}" : info}\n`);
  state.text(code, false);
  // A newline before the closing fence, as prosemirror-markdown's `code_block`: the parser drops one,
  // so code ending in a newline keeps it.
  state.write("\n");
  state.write(fence);
  state.closeBlock(closing);
}

/**
 * A fence with a caption among its attributes reads as a figure: the fence, then the caption as
 * plain text, in `code_figure` and `code_caption` tokens.
 */
const captionedFences: MarkdownItPlugin = (md) => {
  md.core.ruler.push("code_figure", (state) => {
    const { tokens } = state;
    for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
      if (token.type !== "fence") continue;
      const caption = parseAttrs(token.info.trim()).caption;
      if (caption === undefined) continue;
      const text = new state.Token("text", "", 0);
      text.content = caption;
      const inline = new state.Token("inline", "", 0);
      inline.content = caption;
      inline.children = caption ? [text] : [];
      const wrap = [new state.Token("code_figure_open", "figure", 1), token, new state.Token("code_caption_open", "figcaption", 1), inline];
      tokens.splice(i, 1, ...wrap, new state.Token("code_caption_close", "figcaption", -1), new state.Token("code_figure_close", "figure", -1));
      i += wrap.length + 1;
    }
  });
};

/**
 * Code blocks as fenced code with their language, ```` ```ts ````, so GitHub highlights them, and
 * a Mermaid block as ```` ```mermaid ````. What else a block keeps goes after the language, where
 * renderers ignore it: `{wrap caption="…" preview="code"}`. Code in the language `math` is
 * ```` ```math {} ````, since a bare ```` ```math ```` is an equation. A fence with a caption reads as a
 * `code_figure`, the code and its `code_caption`. Indented code reads as a block with no language.
 * With `captions: false`, as `codeBlock({ captions: false })` has it, a fence's caption is dropped.
 */
const codeBlockMarkdown = ({ captions = true }: Pick<CodeBlockOptions, "captions"> = {}) =>
  markdownRule.of({
    plugins: captions ? [captionedFences] : [],
    nodes: {
      code_block: (state, node) => writeFence(state, node, null, node),
      code_figure: (state, node) => {
        const code = node.firstChild;
        if (code) writeFence(state, code, node.lastChild?.textContent ?? "", node);
      },
      // Alone, as a slice copied from inside one: its words.
      code_caption: (state, node) => {
        state.text(node.textContent);
        state.closeBlock(node);
      },
    },
    tokens: {
      fence: { block: "code_block", getAttrs: infoAttrs, noCloseToken: true },
      code_block: { block: "code_block", noCloseToken: true },
      code_figure: { block: "code_figure" },
      code_caption: { block: "code_caption" },
    },
  });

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
const languageMenu = plugin.of(languageMenuPlugin());
const vscodePaste = sameFor((pasteFromEditor: NonNullable<CodeBlockOptions["pasteFromEditor"]>) => plugin.of(vscodePastePlugin(pasteFromEditor)));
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
    !indentUnit ? union() : union(indent.handler.of(indentCodeWith(indentUnit)), outdent.handler.of(outdentCodeWith(indentUnit))),
    enter.handler.of(newlineKeepingIndent),
    deleteBackward.handler.of(codeBlockToParagraph),
    setCodeBlock.handler.of(makeCodeBlock),
    exitCodeBlock.handler.of(exitCode),
    languageMenu,
    fenceOn === "backticks"
      ? inputRule.of(() => new InputRule(/^```$/, (state, _match, start, end) => fenceToCode(state, start, end, { language: language() }, lineAfterFence)))
      : enter.handler.of(fenceOnEnter(language, lineAfterFence)),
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
      command: setCodeBlock,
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
    plugin.of(
      new Plugin({
        props: { handlePaste: (view, _event, slice) => view.state.selection.$from.parent.type.name === "code_caption" && pasteOneLine(view, slice) },
      }),
    ),
    blockWidth({ type: "code_figure" }),
    enter.handler.of(leaveCodeCaption),
    deleteBackward.handler.of(deleteCodeCaptionBackward),
    // Before the code's own ⌘Enter, which would leave the code for a line inside the figure.
    Prec.high(exitCodeBlock.handler.of(exitCodeFigure)),
    toggleCodeCaption.handler.of(toggleSelectedCodeCaption),
    exitCodeCaption.handler.of(leaveCaptionToCode),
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
