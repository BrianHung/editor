import { Fragment, type Mark, type Node } from "prosemirror-model";
import type { MarkdownRule, NodeSerializer } from "./rules";
import { startsLine } from "./syntax";

/** A pattern for `word` in either case, a letter at a time: `[hH][tT][tT][pP]`. */
const anyCase = (word: string) => [...word].map((c) => `[${c}${c.toUpperCase()}]`).join("");

/** Characters every rule asks to escape, as one pattern. */
export function escapes(rules: readonly MarkdownRule[]): RegExp {
  const sources = [
    // Inline HTML and character references are read: a `<` that would start a tag, and an `&` that
    // would start a reference.
    "<(?=[A-Za-z/!?])",
    "&(?=#|[A-Za-z][A-Za-z0-9]*;)",
    // A bare URL or email is read as a link (markdown-it's linkify, in any case): a scheme's `:`, and
    // the `@` of an address. A scheme starts after anything but a letter or digit (`_http://` too).
    `(?<=(?<![A-Za-z0-9])(?:${anyCase("http")}${anyCase("s")}?|${anyCase("ftp")})):(?=//)`,
    `(?<=(?<![A-Za-z0-9])${anyCase("mailto")}):`,
    "(?<=[\\w.+-])@(?=[\\w-]+(?:\\.[\\w-]+)+)",
    // A heading's closing `#`s, after a space (or its `# `) at the end of its line, are dropped:
    // escaped anywhere, `\#` reading as `#`.
    "(?<=^|[ \\t])#(?=#*[ \\t]*$)",
    ...rules.flatMap((r) => (r.escape ? [r.escape.source] : [])),
  ];
  return new RegExp(sources.map((s) => `(?:${s})`).join("|"), "g");
}

/**
 * What starts a block only where a line starts, beyond what prosemirror-markdown escapes there: `1)`,
 * which starts a list as `1.` does; `1.` alone on its line, and `+` alone or before a tab; `:::`, a
 * container; and a line of `=` under a line, a heading's underline (after a hard break it would be).
 */
const LINE_START = /(?<=^\d+)\)(?=\s|$)|(?<=^\d+)\.(?=[ \t]*$)|^\+(?=\s|$)|^:(?=::)|^=(?==*[ \t]*$)/;

/**
 * `write`, for text where what is around it matters. Whitespace a line starts or a block ends with
 * (a textblock's first text or the first after a hard break; its last) is written as a reference,
 * as Markdown drops it (or reads four leading spaces as code), and so is a first character a rule's
 * `escapeAfter` names for the node before. Where the text starts a line of the output, after no mark's
 * delimiter, what would start a block there is escaped (`- `, `# `, `1. `, `:::`, `LINE_START`).
 */
export function textWriter(write: NodeSerializer, escapeAfter: ReadonlyMap<string, RegExp>): NodeSerializer {
  const wrapped: NodeSerializer = (state, node, parent, index) => {
    const before = parent.maybeChild(index - 1);
    const afterBreak = before?.type.name === (state.options.hardBreakNodeName ?? "hard_break");
    const text = node.text ?? "";
    const rest = (from: number) => node.type.schema.text(text.slice(from), node.marks);
    if (parent.isTextblock && index === parent.childCount - 1 && /[ \t]$/.test(text)) {
      if (text.length > 1) wrapped(state, node.type.schema.text(text.slice(0, -1), node.marks), parent, index);
      state.text(text.endsWith("\t") ? "&#9;" : "&#32;", false);
      return;
    }
    const first = text.codePointAt(0) ?? 0;
    const startsBlockLine = parent.isTextblock && (index === 0 || afterBreak);
    if ((startsBlockLine && /^[ \t]/.test(text)) || (before && escapeAfter.get(before.type.name)?.test(String.fromCodePoint(first)))) {
      state.text(`&#${first};`, false);
      if (text.length > String.fromCodePoint(first).length) write(state, rest(String.fromCodePoint(first).length), parent, index);
      return;
    }
    if (!startsLine(state)) return write(state, node, parent, index);
    // prosemirror-markdown escapes `1.` before any whitespace, but writes a space after it.
    const number = /^\d+\.(?=\t)/.exec(text)?.[0];
    if (number) {
      state.text(`${number.slice(0, -1)}\\.`, false);
      write(state, rest(number.length), parent, index);
      return;
    }
    state.text(state.esc(text, true).replace(LINE_START, "\\$&"), false);
  };
  return wrapped;
}

/** A whitespace-only run of text. */
const isBlank = (node: Node | undefined) => !!node?.isText && !/\S/.test(node.text ?? "");

/** `content` with whitespace at either end of a run of an `expels` mark taken out of it. */
function expelFrom(content: Fragment, expels: (mark: Mark) => boolean): Fragment {
  // Each text split where its whitespace starts and ends, so a run's edges are pieces of their own.
  const pieces: Node[] = [];
  content.forEach((child) => {
    if (!child.isText || !child.marks.some(expels)) pieces.push(child);
    else for (const text of /^(\s*)([\s\S]*?)(\s*)$/.exec(child.text ?? "")?.slice(1) ?? []) if (text) pieces.push(child.type.schema.text(text, child.marks));
  });
  const marks = pieces.map((piece) => piece.marks);
  pieces.forEach((piece, start) => {
    for (const mark of piece.marks) {
      if (!expels(mark) || mark.isInSet(pieces[start - 1]?.marks ?? [])) continue;
      let end = start;
      while (pieces[end] && mark.isInSet(pieces[end]?.marks ?? [])) end++;
      const drop = (i: number) => (marks[i] = mark.removeFromSet(marks[i] ?? []));
      let from = start;
      for (; from < end && isBlank(pieces[from]); from++) drop(from);
      for (let to = end - 1; to > from && isBlank(pieces[to]); to--) drop(to);
    }
  });
  return Fragment.fromArray(pieces.map((piece, i) => (piece.isText ? piece.mark(marks[i] ?? []) : piece)));
}

/**
 * `node` with whitespace at either end of an `expels` mark moved out of it, as Markdown can't keep it
 * there (`**a **` is no emphasis): done before writing, prosemirror-markdown's own move
 * (`expelEnclosingWhitespace`), made as it writes, can leave a delimiter against the whitespace when
 * a mark covers whitespace alone.
 */
export function expelWhitespace(node: Node, expels: (mark: Mark) => boolean): Node {
  if (node.isLeaf) return node;
  const content = node.isTextblock ? expelFrom(node.content, expels) : node.content;
  const children: Node[] = [];
  content.forEach((child) => void children.push(node.isTextblock ? child : expelWhitespace(child, expels)));
  const next = Fragment.fromArray(children);
  return next.eq(node.content) ? node : node.copy(next);
}
