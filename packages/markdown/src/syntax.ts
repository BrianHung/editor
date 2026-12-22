import { hasRule } from "@mdit/helper";
import { container as mditContainer } from "@mdit/plugin-container";
import type { StateCore, Token } from "markdown-it";
import type { MarkdownSerializerState } from "prosemirror-markdown";
import type { Node, Mark } from "prosemirror-model";
import type { MarkdownItPlugin, MarkSerializerSpec, NodeSerializer } from "./rules";

/*
 * The syntax for what Markdown has none for, shared by the packages' rules:
 *
 * - Blocks are containers, the generic directive syntax remark-directive and markdown-it's
 *   containers read: `:::callout{icon="💡"}`, the body, then `:::`. A container holding another
 *   has a longer fence (`::::columns`).
 * - Inline content is the HTML element the node already writes: `<u>`, `<sub>`, a mention's
 *   `<span data-node="mention">`. GitHub and other renderers show it as HTML.
 */

const ESCAPED: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "\\": "&#92;",
  "}": "&#125;",
  "`": "&#96;",
  "\n": "&#10;",
};
/**
 * A value escaped for a quoted attribute: HTML's escapes, and `}` and line breaks as references, so
 * it stays inside its braces and line; and `\\` as one, which `parseAttrs` reads as an escape.
 */
const escapeValue = (value: string) => value.replace(/[&<>"\\}`\n]/g, (char) => ESCAPED[char] ?? char);

const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const UNESCAPE = /\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])|&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi;

/**
 * `text` with its backslash escapes and character references read, as markdown-it reads an
 * attribute's value. Of the named references, only XML's five are read (the writer makes no
 * others): markdown-it's table of them isn't loaded for the rest.
 */
function unescapeValue(text: string): string {
  return text.replace(UNESCAPE, (all, escaped?: string, hex?: string, decimal?: string, name?: string) => {
    if (escaped) return escaped;
    if (name) return NAMED[name] ?? all;
    const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : all;
  });
}

/** A value an attribute is written with: a string or number as it is, `true` as the bare name, and `false`, `null` and `undefined` left out. */
export type AttrValue = string | number | boolean | null | undefined;

/** Each attribute written: `name="value"`, or the bare name for `true`. */
const writtenAttrs = (attrs: Readonly<Record<string, AttrValue>>): string[] =>
  Object.entries(attrs).flatMap(([name, value]) =>
    value === true ? [name] : value === false || value === null || value === undefined ? [] : [`${name}="${escapeValue(String(value))}"`],
  );

/** Attributes as a container writes them after its name: `{icon="💡" wrap}`, or "" for none. */
export function formatAttrs(attrs: Readonly<Record<string, AttrValue>>): string {
  const written = writtenAttrs(attrs);
  return written.length ? `{${written.join(" ")}}` : "";
}

const ATTR = /([\w-]+)(?:="([^"]*)"|=([^\s"}]+))?/g;

/** The attributes in `{icon="💡" wrap}`, each a string ("" for a bare name), or none for text without braces. */
export function parseAttrs(text: string): Record<string, string> {
  const inside = /\{([^}]*)\}\s*$/.exec(text)?.[1] ?? "";
  const out: Record<string, string> = {};
  for (const [, name = "", quoted, bare] of inside.matchAll(ATTR)) out[name] = unescapeValue(quoted ?? bare ?? "");
  return out;
}

/** An HTML start tag: `htmlTag("span", { "data-node": "mention", "data-id": "u1" })` is `<span data-node="mention" data-id="u1">`. */
export function htmlTag(tag: string, attrs: Readonly<Record<string, AttrValue>> = {}): string {
  return `<${[tag, ...writtenAttrs(attrs)].join(" ")}>`;
}

/** A token's attributes as a record: `{ src: "…" }`. */
export const tokenAttrs = (token: Token): Record<string, string> => Object.fromEntries((token.attrs ?? []).map(([name, value]) => [name, String(value)]));

/**
 * The index of the token that closes the one at `open` (the last token when none does), for a
 * markdown-it core rule. Tokens are paired by counting opens and closes, not by `level`, which
 * tokens another rule made may not set.
 */
export function closingToken(tokens: readonly Token[], open: number): number {
  // From `open` on, not from the start: a rule asking this of each item in turn stays linear.
  for (let i = open + 1, depth = 1; i < tokens.length; i++) {
    depth += tokens[i]?.nesting ?? 0;
    if (depth === 0) return i;
  }
  return tokens.length - 1;
}

const nameOf = (params: string) => /^\s*([\w-]+)/.exec(params)?.[1];

/**
 * A markdown-it plugin reading `:::name{attrs}`, the body, and `:::` as `container_<name>_open` and
 * `container_<name>_close` tokens, with the attributes on the opening one. Rules asking for the same
 * name share one, by its rules' names.
 */
export function container(name: string): MarkdownItPlugin {
  return (md) => {
    md.use(mditContainer, { name, validate: (params: string) => nameOf(params) === name });
    if (hasRule(md, `container_${name}_attrs`, "core")) return;
    // Right after the inline rule, ahead of every rule that rewrites tokens, whatever order they are added in.
    md.core.ruler.after("inline", `container_${name}_attrs`, (state) => {
      for (const token of state.tokens) if (token.type === `container_${name}_open`) token.attrs = Object.entries(parseAttrs(token.info));
    });
  };
}

/** An inline token joining the inline content of `inlines`, a line break between each. */
function joinInline(state: StateCore, inlines: readonly Token[]): Token {
  const joined = new state.Token("inline", "", 0);
  joined.content = inlines.map((t) => t.content).join("\n");
  joined.children = inlines.flatMap((t, i) => [...(i ? [new state.Token("softbreak", "br", 0)] : []), ...(t.children ?? [])]);
  return joined;
}

/**
 * A markdown-it plugin reading a container whose body is a caption as `container_<name>_open`, one
 * inline token and `container_<name>_close`. With `caption: false` it is one `container_<name>` token.
 */
export function leafContainer(name: string, { caption = true }: { caption?: boolean | undefined } = {}): MarkdownItPlugin {
  return (md) => {
    md.use(container(name));
    if (hasRule(md, `container_${name}_leaf`, "core")) return;
    // Once its attributes are read and before any rule that rewrites the tokens inside (an image
    // alone in a paragraph as a block), so its body is read as a caption whatever order they are added in.
    md.core.ruler.after(`container_${name}_attrs`, `container_${name}_leaf`, (state) => {
      const { tokens } = state;
      for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
        if (token.type !== `container_${name}_open`) continue;
        const end = closingToken(tokens, i);
        const inlines = tokens.slice(i + 1, end).filter((t) => t.type === "inline");
        if (caption) tokens.splice(i + 1, end - i - 1, joinInline(state, inlines));
        else {
          token.type = `container_${name}`;
          token.nesting = 0;
          tokens.splice(i + 1, end - i);
        }
      }
    });
  };
}

const VOID = new Set(["br", "img", "hr", "wbr"]);
const START = /^<([a-zA-Z][\w-]*)((?:\s+[^\s"'=<>/`]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>$/;
const HTML_ATTR = /([^\s"'=<>/`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** An inline HTML start tag's name and attributes, and whether it closes itself. */
function startTag(html: string): { tag: string; attrs: Record<string, string>; empty: boolean } | null {
  const [, name, list = "", close] = START.exec(html.trim()) ?? [];
  if (!name) return null;
  const attrs: Record<string, string> = {};
  for (const [, attr = "", a, b, c] of list.matchAll(HTML_ATTR)) attrs[attr.toLowerCase()] = unescapeValue(a ?? b ?? c ?? "");
  const tag = name.toLowerCase();
  return { tag, attrs, empty: !!close || VOID.has(tag) };
}

const endTag = (html: string) => /^<\/([a-zA-Z][\w-]*)\s*>$/.exec(html.trim())?.[1]?.toLowerCase();

/** Options for `htmlElement`. */
export interface HtmlElementOptions {
  /** The element is one node with no content, such as a mention: one `name` token, its text as the token's `content`. */
  atom?: boolean | undefined;
}

/**
 * A markdown-it plugin reading inline HTML elements that `match` as `<name>_open` and
 * `<name>_close` tokens, or one `<name>` token for an empty element, with the element's attributes.
 */
export function htmlElement(
  name: string,
  match: (tag: string, attrs: Readonly<Record<string, string>>) => boolean,
  { atom = false }: HtmlElementOptions = {},
): MarkdownItPlugin {
  const rewrite = (children: Token[]) => {
    for (let i = 0, token: Token | undefined; (token = children[i]); i++) {
      if (token.type !== "html_inline") continue;
      const start = startTag(token.content);
      if (!start || !match(start.tag, start.attrs)) continue;
      token.attrs = Object.entries(start.attrs);
      token.tag = start.tag;
      if (start.empty) {
        token.type = name;
        continue;
      }
      let depth = 0;
      const end = children.findIndex((t, j) => {
        if (j <= i || t.type !== "html_inline") return false;
        if (startTag(t.content)?.tag === start.tag) depth++;
        else if (endTag(t.content) === start.tag && depth-- === 0) return true;
        return false;
      });
      const close = children[end];
      if (!close) continue;
      if (atom) {
        token.type = name;
        token.content = children
          .slice(i + 1, end)
          .map((t) => (t.type === "softbreak" ? " " : t.content))
          .join("");
        children.splice(i + 1, end - i);
      } else {
        token.type = `${name}_open`;
        token.nesting = 1;
        close.type = `${name}_close`;
        close.nesting = -1;
      }
    }
  };
  return (md) => {
    md.core.ruler.push(`html_${name}`, (state) => {
      for (const token of state.tokens) if (token.children) rewrite(token.children);
    });
  };
}

/** Whether `node` is written as a container, by the serializer's `containers` option (`Markdown` sets it from its rules). */
function isContainerFor(state: MarkdownSerializerState): (node: Node) => boolean {
  const containers = "containers" in state.options ? state.options.containers : undefined;
  return typeof containers === "function" ? (node) => containers(node) === true : () => false;
}

/** The class of a `MarkdownSerializerState`, with the constructor its types leave out: the serializer makes one per document this way. */
export type StateClass = new (nodes: OpenState["nodes"], marks: OpenState["marks"], options: MarkdownSerializerState["options"]) => OpenState;

/** The parts of a `MarkdownSerializerState` its types leave out (`@internal`): its class, its writers and what it wrote. */
export interface OpenState extends MarkdownSerializerState {
  readonly constructor: StateClass;
  readonly nodes: Record<string, NodeSerializer>;
  readonly marks: Record<string, MarkSerializerSpec>;
  readonly out: string;
  /** The textblock being written: its Markdown so far, each mark delimiter in it, and whether it starts a line. */
  readonly inlineContext: { text: string; markup: readonly { from: number; to: number; open: boolean }[]; start: boolean } | null;
  /** Whether the link being written is an autolink, `<https://…>`, whose text isn't escaped. */
  inAutolink: boolean | undefined;
  flushClose(size?: number): void;
}

/** `state`, with what its types leave out (see `OpenState`). */
export const open = (state: MarkdownSerializerState): OpenState => state as OpenState;

/** Whether what is written next in a textblock starts a line of the output, with no delimiter or text before it there. */
export function startsLine(state: MarkdownSerializerState): boolean {
  const inline = open(state).inlineContext;
  return !inline || (inline.text ? inline.text.endsWith("\n") : inline.start);
}

/** The Markdown written so far in the textblock being written, "" outside one. */
export const writtenBefore = (state: MarkdownSerializerState): string => open(state).inlineContext?.text ?? "";

/**
 * The mark delimiters closed right before what is written next in a textblock, as written (`**`,
 * `*`), or "" when text or an opening delimiter comes right before it. A delimiter opening there with
 * the same character would join them into one run, which reads as neither.
 */
export function closedBefore(state: MarkdownSerializerState): string {
  const inline = open(state).inlineContext;
  if (!inline) return "";
  let from = inline.text.length;
  for (const markup of [...inline.markup].reverse()) {
    if (markup.open || markup.to !== from) break;
    from = markup.from;
  }
  // Whitespace they close over is moved out after them (`expelEnclosingWhitespace`), between them and what comes next.
  return /\s$/.test(inline.text.slice(0, from)) ? "" : inline.text.slice(from);
}

/**
 * Put the next block on the line after the block just written, with no blank line between them, as
 * a tight list's items are: for blocks markdown-it reads as two without one (a fence beside a
 * paragraph), in an item of a list that must read back tight.
 */
export const skipBlankLine = (state: MarkdownSerializerState): void => open(state).flushClose(1);

/**
 * `node`'s inline content as Markdown, as `state.renderInline` writes it, as a string: written by a
 * state of its own with `state`'s writers and options, for a writer that escapes `escaping` in all
 * of it, code and attributes included, as a table's cell escapes `|`. Text's own escape of
 * `escaping` is left out, so nothing is escaped twice.
 */
export function inlineMarkdown(state: MarkdownSerializerState, node: Node, escaping: string): string {
  const { constructor: State, nodes, marks } = open(state);
  const extra = state.options.escapeExtraCharacters;
  const quoted = escaping.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  // Made from `state`'s class, as importing prosemirror-markdown's loads markdown-it.
  const inner = new State(nodes, marks, {
    ...state.options,
    ...(extra && { escapeExtraCharacters: new RegExp(`(?!${quoted})(?:${extra.source})`, "g") }),
  });
  inner.renderInline(node);
  return inner.out;
}

/**
 * The fence's length for `node`: longer than any run of colons in its textblocks and any container's
 * fence inside it. Each node inside is looked at once.
 */
function fenceLength(node: Node, isContainer: (node: Node) => boolean): number {
  let length = 3;
  const colons = (text: string) => {
    for (const [run] of text.matchAll(/:{3,}/g)) length = Math.max(length, run.length + 1);
  };
  if (node.isTextblock) colons(node.textContent);
  node.descendants((child) => {
    if (isContainer(child)) length = Math.max(length, fenceLength(child, isContainer) + 1);
    else if (child.isTextblock) colons(child.textContent);
    else return true;
    return false;
  });
  return length;
}

/**
 * Write `node` as a container: `:::name{attrs}`, what `body` writes, and `:::`. The fence is longer
 * than any inside it, so containers nest.
 */
export function writeContainer(
  state: MarkdownSerializerState,
  node: Node,
  name: string,
  attrs: Readonly<Record<string, AttrValue>>,
  body?: (state: MarkdownSerializerState) => void,
): void {
  const fence = ":".repeat(fenceLength(node, isContainerFor(state)));
  state.write(`${fence}${name}${formatAttrs(attrs)}`);
  state.ensureNewLine();
  body?.(state);
  state.ensureNewLine();
  state.write(fence);
  state.closeBlock(node);
}

/** A mark the writer opens or closes before the child of the textblock at `index`, and whether its delimiter moves whitespace out of it. */
export interface Marker {
  mark: Mark;
  open: boolean;
  index: number;
  expels: boolean;
}

/** The writers' marks, each telling what it writes to `sink`, while one textblock is recorded. */
interface Recorder {
  marks: Record<string, MarkSerializerSpec>;
  block: Node | null;
  sink: Marker[];
  byBlock: WeakMap<Node, readonly Marker[]>;
}

const recorders = new WeakMap<Readonly<Record<string, MarkSerializerSpec>>, Recorder>();

function recorderFor(marks: Readonly<Record<string, MarkSerializerSpec>>): Recorder {
  const recorder = recorders.get(marks);
  if (recorder) return recorder;
  const made: Recorder = { marks: {}, block: null, sink: [], byBlock: new WeakMap() };
  for (const [name, spec] of Object.entries(marks)) {
    const told =
      (written: MarkSerializerSpec["open"], open: boolean): MarkSerializerSpec["open"] =>
      (state, mark, parent, index) => {
        const delimiter = typeof written === "string" ? written : written(state, mark, parent, index);
        // Read once the writer has chosen its delimiter, as it may say per run whether that moves whitespace.
        if (parent === made.block) made.sink.push({ mark, open, index, expels: !!spec.expelEnclosingWhitespace });
        return delimiter;
      };
    // Over the writer's spec rather than a copy, so what it says per run reads through.
    made.marks[name] = Object.assign(Object.create(spec), { open: told(spec.open, true), close: told(spec.close, false) });
  }
  // A writer asking from inside the recording asks with the recording's own marks.
  recorders.set(marks, made).set(made.marks, made);
  return made;
}

/**
 * The marks the writers open and close writing `block`'s inline content (with a state of class
 * `State`), in the order they write them, or null while they are being recorded (a writer asking
 * from inside the recording). The order depends on the marks alone, never on which delimiter a
 * writer chooses.
 */
export function markersOf(
  State: StateClass,
  nodes: Readonly<Record<string, NodeSerializer>>,
  marks: Readonly<Record<string, MarkSerializerSpec>>,
  options: MarkdownSerializerState["options"],
  block: Node,
): readonly Marker[] | null {
  const recorder = recorderFor(marks);
  if (recorder.block) return null;
  let markers = recorder.byBlock.get(block);
  if (!markers) {
    recorder.block = block;
    recorder.sink = [];
    try {
      new State(nodes, recorder.marks, options).renderInline(block);
    } finally {
      recorder.block = null;
    }
    recorder.byBlock.set(block, (markers = recorder.sink));
  }
  return markers;
}

/** What a delimiter stands beside, as CommonMark judges its flanking: a line's edge counts as a space; an inline node, whose writing isn't known, as `"other"`. */
export type Flank = "space" | "punctuation" | "word" | "other";

/** Punctuation as CommonMark has it. */
const PUNCTUATION = /[\p{P}\p{S}]/u;

const flankOf = (char: string): Flank => (!char || /\s/.test(char) ? "space" : PUNCTUATION.test(char) ? "punctuation" : "word");

/** What starts `child` as written, where whitespace a line starts with is written as a reference (`textWriter`). */
function startOf(parent: Node, index: number, hardBreak: string): Flank {
  const child = parent.maybeChild(index);
  if (!child) return "space";
  if (!child.isText) return "other";
  const flank = flankOf(child.text?.charAt(0) ?? "");
  const startsLine = index === 0 || parent.child(index - 1).type.name === hardBreak;
  return flank === "space" && startsLine ? "punctuation" : flank;
}

/** What ends `child` as written, where whitespace a textblock ends with is written as a reference. */
function endOf(parent: Node, index: number): Flank {
  const child = parent.child(index);
  if (!child.isText) return "other";
  const flank = flankOf(child.text?.slice(-1) ?? "");
  return flank === "space" && index === parent.childCount - 1 ? "punctuation" : flank;
}

/**
 * What the delimiters of `mark`'s run opening at `index` of `parent` will stand between, as written:
 * the opening one, `[before, after]`, and the closing one. Another mark's delimiter beside one is
 * punctuation. Null while the writers' marks are being recorded, when no delimiter's choice counts.
 */
export function delimiterFlanks(
  state: MarkdownSerializerState,
  mark: Mark,
  parent: Node,
  index: number,
): { open: [Flank, Flank]; close: [Flank, Flank] } | null {
  const { constructor: State, nodes, marks } = open(state);
  const markers = markersOf(State, nodes, marks, state.options, parent);
  if (!markers) return null;
  const hardBreak = state.options.hardBreakNodeName ?? "hard_break";
  const opened = markers.findIndex((m) => m.open && m.index === index && m.mark.eq(mark));
  const closed = markers.findIndex((m, i) => i > opened && !m.open && m.mark.eq(mark));
  const at = markers[closed]?.index ?? parent.childCount;
  const besides = (i: number, j: number) => markers[i]?.index === j;
  return {
    open: [flankOf(writtenBefore(state).slice(-1)), besides(opened + 1, index) ? "punctuation" : startOf(parent, index, hardBreak)],
    close: [besides(closed - 1, at) ? "punctuation" : endOf(parent, at - 1), besides(closed + 1, at) ? "punctuation" : startOf(parent, at, hardBreak)],
  };
}
