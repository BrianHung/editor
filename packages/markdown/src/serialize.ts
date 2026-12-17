import { type MarkdownSerializer, MarkdownSerializerState } from "prosemirror-markdown";
import { Fragment, type Mark, type Node } from "prosemirror-model";
import { type Marker, markersOf } from "./markers";
import type { MarkdownRule, NodeSerializer } from "./rules";
import { type StateClass, startsLine } from "./syntax";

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

/**
 * The marks each child loses from the whitespace at its ends, as prosemirror-markdown's writer moves
 * it (`expelEnclosingWhitespace`): at its start, those opened before it from the first that moves
 * whitespace on, which it moves the whitespace before; at its end, those closed after it up to the
 * last of the first run that moves whitespace, which it moves the whitespace after.
 */
function expelled(markers: readonly Marker[], count: number) {
  const lead = Array.from({ length: count }, (): Mark[] => []);
  const trail = Array.from({ length: count }, (): Mark[] => []);
  for (let index = 0; index <= count; index++) {
    const at = markers.filter((m) => m.index === index);
    const closed = at.filter((m) => !m.open);
    let last = closed.findIndex((m) => m.expels);
    if (last >= 0 && index > 0) {
      while (closed[last + 1]?.expels) last++;
      trail[index - 1]?.push(...closed.slice(0, last + 1).map((m) => m.mark));
    }
    const opened = at.filter((m) => m.open);
    const first = opened.findIndex((m) => m.expels);
    if (first >= 0) lead[index]?.push(...opened.slice(first).map((m) => m.mark));
  }
  return { lead, trail };
}

/** `marks` less those in `lost`. */
const without = (marks: readonly Mark[], lost: readonly Mark[]) => marks.filter((mark) => !mark.isInSet(lost));

/**
 * `block`'s content with whitespace taken out of the marks the writer would move it out of, or null
 * when it moves none. Text a mark writes verbatim (code) is written whole, its whitespace inside it.
 */
function expelOnce(block: Node, markers: readonly Marker[], verbatim: (mark: Mark) => boolean): Fragment | null {
  const { lead, trail } = expelled(markers, block.childCount);
  let changed = false;
  const children: Node[] = [];
  block.forEach((child, _, i) => {
    const [, start = "", middle = "", end = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(child.text ?? "") ?? [];
    const leads = lead[i] ?? [];
    const trails = trail[i] ?? [];
    const loses = (part: string, lost: readonly Mark[]) => !!part && child.marks.some((mark) => mark.isInSet(lost));
    if (!child.isText || child.marks.some(verbatim) || !(middle ? loses(start, leads) || loses(end, trails) : loses(start, [...leads, ...trails]))) {
      children.push(child);
      return;
    }
    changed = true;
    const text = (part: string, marks: readonly Mark[]) => void (part && children.push(child.type.schema.text(part, marks)));
    if (!middle) text(start, without(child.marks, [...leads, ...trails]));
    else {
      text(start, without(child.marks, leads));
      text(middle, child.marks);
      text(end, without(child.marks, trails));
    }
  });
  return changed ? Fragment.fromArray(children) : null;
}

/** `MarkdownSerializerState`, with the constructor its types leave out (`@internal`). */
const SerializerState = MarkdownSerializerState as unknown as StateClass;

/**
 * Moves whitespace out of the marks wherever prosemirror-markdown's writer would move it
 * (`expelEnclosingWhitespace`), as Markdown can't keep it inside (`**a **` is no emphasis). The
 * writer moves it as it writes, by where it opens and closes each mark, which can part a mark's run
 * in two (`*~~it~~* ~~and~~`, where emphasis ends inside a strike) and so lose the mark from the
 * whitespace between. Done to the document first, to a fixed point, the writer is given a document
 * it writes as it is: what it writes reads back to that document, which writes the same.
 */
export function whitespaceExpeller({ nodes, marks, options }: MarkdownSerializer): (doc: Node) => Node {
  const markers = (block: Node) => markersOf(SerializerState, nodes, marks, options, block) ?? [];
  const verbatim = (mark: Mark) => marks[mark.type.name]?.escape === false;
  const expel = (node: Node): Node => {
    if (node.isLeaf) return node;
    if (node.isTextblock) {
      let block = node;
      for (let next = expelOnce(block, markers(block), verbatim); next; next = expelOnce(block, markers(block), verbatim)) block = block.copy(next);
      return block;
    }
    const children: Node[] = [];
    node.forEach((child) => void children.push(expel(child)));
    const content = Fragment.fromArray(children);
    return content.eq(node.content) ? node : node.copy(content);
  };
  return expel;
}
