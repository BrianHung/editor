import { alert } from "@mdit/plugin-alert";
import { tasklist } from "@mdit/plugin-tasklist";
import { type Extension, plugin, editorError, isInCode } from "@editor-components/core";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import { MarkdownParser, MarkdownSerializer, type ParseSpec, MarkdownSerializerState } from "prosemirror-markdown";
import { Fragment, type Mark, type MarkType, type Node, type Schema, Slice } from "prosemirror-model";
import { type EditorState, Plugin } from "prosemirror-state";
import { type FrontMatterRule, type MarkdownItPlugin, type MarkdownRule, type MarkSerializerSpec, markdownRule, type NodeSerializer } from "./rules";
import { type Marker, markersOf, type StateClass, startsLine } from "./syntax";

/** A line that ends front matter. */
const CLOSE = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m;
/** Front matter's first line: a key (`title:`, `"a b":`) or a comment, not a list's `- `. */
const FIRST = /^(?:#|(?!-\s)\S.*?:(?:\s|$))/;
/** Any later unindented line of a mapping: a key, a comment, or an item of a key's list (`- a`, as YAML lets it go unindented). */
const LINE = /^(?:#|-(?:\s|$)|\S.*?:(?:\s|$))/;
/** A key's line, at the top level: `title:`, `"a b":`. */
const KEY = /^(?!#|-(?:\s|$))\S.*?:(?:\s|$)/m;
/** A top-level `key: value` line. */
const KEY_VALUE = /^([\w-]+)[ \t]*:[ \t]*(.*?)\s*$/;

/**
 * The front matter `text` opens with, as YAML front matter is found: `---` on the first line, to the
 * next line of `---` or `...`. Its first line is a key or a comment (or there is none), at least
 * one line is a key, and every other unindented line a key, a comment or a key's list item, as in a
 * YAML mapping, so a rule followed by a blank line, a list, prose or a heading isn't taken for it. Returns the YAML between, and where the
 * Markdown after it starts.
 */
export function frontMatterOf(text: string): { yaml: string; end: number } | null {
  const open = /^---[ \t]*\r?\n/.exec(text);
  if (!open) return null;
  const rest = text.slice(open[0].length);
  const close = CLOSE.exec(rest);
  if (!close) return null;
  const yaml = rest.slice(0, close.index);
  // Comments alone aren't front matter: `---`, `# Title`, `---` is a rule, a heading and a rule.
  if (yaml && (!FIRST.test(yaml) || !KEY.test(yaml))) return null;
  // A block mapping: what isn't indented is a key, so prose between two rules isn't taken for it.
  if (yaml.split(/\r?\n/).some((line) => /^\S/.test(line) && !LINE.test(line))) return null;
  return { yaml, end: open[0].length + close.index + close[0].length };
}

/**
 * Front matter's top-level `key: value` lines; a value that is JSON is read as JSON, anything else
 * as text. A key with nothing after it, a list or a mapping under it, is left out: this isn't a
 * YAML reader, and the rules read scalars.
 */
function readFrontMatter(yaml: string): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const line of yaml.split(/\r?\n/)) {
    const [, key, value] = KEY_VALUE.exec(line) ?? [];
    if (key === undefined || !value) continue;
    try {
      data[key] = JSON.parse(value);
    } catch {
      // Not a JSON value: a bare YAML string, quoted or not.
      data[key] = value.replace(/^'(.*)'$/, "$1");
    }
  }
  return data;
}

/** Whether a parse spec's node or mark is in the schema. */
const inSchema = (schema: Schema, spec: ParseSpec) =>
  (!spec.block || !!schema.nodes[spec.block]) && (!spec.node || !!schema.nodes[spec.node]) && (!spec.mark || !!schema.marks[spec.mark]);

/** The token types prosemirror-markdown handles for `tokens`, as it names them. */
function handledTypes(tokens: Readonly<Record<string, ParseSpec>>): Set<string> {
  const handled = new Set(["text", "inline", "softbreak"]);
  for (const [type, spec] of Object.entries(tokens)) {
    const single = spec.noCloseToken || type === "code_inline" || type === "code_block" || type === "fence";
    if ((spec.block || spec.mark || spec.ignore) && !single) handled.add(`${type}_open`).add(`${type}_close`);
    else handled.add(type);
  }
  return handled;
}

/** A markdown-it plugin that keeps what no rule reads as text, and drops HTML comments. */
function unknownTokens(schema: Schema, tokens: Readonly<Record<string, ParseSpec>>): MarkdownItPlugin {
  const handled = handledTypes(tokens);
  const textblockOpens = new Set(
    Object.entries(tokens)
      .filter(([, spec]) => spec.block && schema.nodes[spec.block]?.isTextblock)
      .map(([type]) => `${type}_open`),
  );
  const make = (state: StateCore, type: string, tag: string, nesting: -1 | 0 | 1, content = "") => {
    const token = new state.Token(type, tag, nesting);
    token.content = content;
    return token;
  };
  const text = (state: StateCore, content: string) => make(state, "text", "", 0, content);
  const paragraph = (state: StateCore, inline: Token) => [make(state, "paragraph_open", "p", 1), inline, make(state, "paragraph_close", "p", -1)];
  const inlineChildren = (state: StateCore, children: Token[]) =>
    children.flatMap((t) => (handled.has(t.type) ? [t] : t.nesting === 0 && t.content ? [text(state, t.markup + t.content + t.markup)] : []));
  return (md) => {
    md.core.ruler.push("unknown_tokens", (state) => {
      const out: Token[] = [];
      // A table the schema has no node for, as its Markdown, a paragraph a row, as a pasted one comes in.
      let rows: string[][] | null = null;
      for (const token of state.tokens) {
        if (rows) {
          if (token.type === "tr_open") rows.push([]);
          else if (token.type === "inline") rows.at(-1)?.push(token.content.replaceAll("|", "\\|"));
          else if (token.type === "table_close") {
            const [head = [], ...body] = rows;
            for (const cells of [head, head.map(() => "-"), ...body]) {
              const row = `| ${cells.join(" | ")} |`;
              const inline = make(state, "inline", "", 0, row);
              inline.children = [text(state, row)];
              out.push(...paragraph(state, inline));
            }
            rows = null;
          }
        } else if (token.type === "table_open" && !handled.has("table_open")) rows = [];
        else if (token.type === "inline") {
          token.children = inlineChildren(state, token.children ?? []);
          const before = out[out.length - 1];
          out.push(...(before && textblockOpens.has(before.type) ? [token] : paragraph(state, token)));
        } else if (handled.has(token.type)) out.push(token);
        else if (token.nesting !== 0 || !token.content.trim() || /^\s*<!--[\s\S]*-->\s*$/.test(token.content)) continue;
        else if (handled.has("fence")) {
          const fence = make(state, "fence", "code", 0, token.content);
          fence.info = token.type === "html_block" ? "html" : token.info;
          out.push(fence);
        } else {
          const inline = make(state, "inline", "", 0, token.content);
          inline.children = [text(state, token.content.replace(/\n$/, ""))];
          out.push(...paragraph(state, inline));
        }
      }
      state.tokens = out;
    });
  };
}

/**
 * A markdown-it plugin that puts a task item's box on its `list_item_open` token, as its `task`
 * attribute, `"checked"` or `"unchecked"`, and takes the box out of its text, right after
 * `@mdit/plugin-tasklist` reads it: every rule after reads a task by its item, whatever order the
 * rules are added in. An item that is only a box (`- [ ]`) is an empty task, which the plugin wants
 * text after; an empty to-do is written that way.
 */
const taskItems: MarkdownItPlugin = (md) => {
  md.core.ruler.after("task_list", "task_items", (state) => {
    const { tokens } = state;
    for (let i = 2; i < tokens.length; i++) {
      const inline = tokens[i];
      const item = tokens[i - 2];
      if (inline?.type !== "inline" || tokens[i - 1]?.type !== "paragraph_open" || item?.type !== "list_item_open") continue;
      const [box, ...rest] = inline.children ?? [];
      const alone = /^\[([ xX])\]$/.exec(inline.content);
      if (box?.type === "checkbox_input") {
        item.attrSet("task", box.attrGet("checked") === null ? "unchecked" : "checked");
        inline.children = rest;
      } else if (alone) {
        item.attrSet("task", alone[1] === " " ? "unchecked" : "checked");
        inline.children = [];
      }
    }
  });
};

/**
 * A markdown-it plugin that closes the marks a mark excludes before it opens, and opens them again
 * after it closes. prosemirror-markdown opens a mark with `addToSet`, which drops the marks it
 * excludes, and closes it with `removeFromSet`, which doesn't put them back: inline code
 * (`excludes: "_"`) in bold read the rest of the bold as plain text (`**Run `npm i` first**`). Split
 * around it in the tokens, the bold goes on after the code.
 */
function excludedMarks(schema: Schema, tokens: Readonly<Record<string, ParseSpec>>): MarkdownItPlugin {
  const markOf = (token: Token) => {
    const spec = tokens[token.type] ?? tokens[token.type.replace(/_(open|close)$/, "")];
    return spec?.mark ? schema.marks[spec.mark] : undefined;
  };
  const excludes = (type: MarkType) => Object.values(schema.marks).some((other) => other !== type && type.excludes(other));
  if (
    !Object.values(tokens).some((spec) => {
      const type = spec.mark ? schema.marks[spec.mark] : undefined;
      return !!type && excludes(type);
    })
  )
    return () => {};
  return (md) => {
    md.core.ruler.push("excluded_marks", (state) => {
      const closing = (open: Token) => {
        const token = new state.Token(open.type.replace(/_open$/, "_close"), open.tag, -1);
        token.markup = open.markup;
        return token;
      };
      for (const block of state.tokens) {
        if (block.type !== "inline" || !block.children) continue;
        const out: Token[] = [];
        const open: Token[] = [];
        // What each open excluding mark closed, innermost last, to open again where it closes.
        const dropped: Token[][] = [];
        for (const token of block.children) {
          const type = markOf(token);
          if (!type) {
            out.push(token);
            continue;
          }
          if (token.nesting === -1) {
            const at = open.map(markOf).lastIndexOf(type);
            if (at >= 0) open.splice(at, 1);
            out.push(token);
            if (excludes(type)) for (const again of dropped.pop() ?? []) out.push(again), open.push(again);
            continue;
          }
          const closed = open.filter((o) => {
            const other = markOf(o);
            return other !== undefined && other !== type && type.excludes(other);
          });
          for (const o of [...closed].reverse()) out.push(closing(o));
          for (const o of closed) open.splice(open.indexOf(o), 1);
          out.push(token);
          if (token.nesting === 1) {
            open.push(token);
            if (excludes(type)) dropped.push(closed);
          } else for (const again of closed) out.push(again), open.push(again);
        }
        block.children = out;
      }
    });
  };
}

/** A pattern for `word` in either case, a letter at a time: `[hH][tT][tT][pP]`. */
const anyCase = (word: string) => [...word].map((c) => `[${c}${c.toUpperCase()}]`).join("");

/** Characters every rule asks to escape, as one pattern. */
function escapes(rules: readonly MarkdownRule[]): RegExp {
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
function textWriter(write: NodeSerializer, escapeAfter: ReadonlyMap<string, RegExp>): NodeSerializer {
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
function whitespaceExpeller({ nodes, marks, options }: MarkdownSerializer): (doc: Node) => Node {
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

/**
 * What a parsed document's text read as: its content, less the nodes the schema puts before any
 * content (a page's empty title).
 */
export function contentRead(doc: Node): Fragment {
  // The shortest run of leading children, each as the schema fills it in, that it puts before the rest.
  for (let i = 0, offset = 0; i < doc.childCount - 1; i++) {
    const child = doc.child(i);
    const filled = child.type.createAndFill();
    if (!filled || !child.eq(filled)) break;
    offset += child.nodeSize;
    const rest = doc.content.cut(offset);
    if (doc.type.contentMatch.fillBefore(rest)?.eq(doc.content.cut(0, offset))) return rest;
  }
  return doc.content;
}

/** A schema's Markdown: a `MarkdownSerializer` and a `MarkdownParser` built from rules. */
export class Markdown {
  /** Writes documents, by the rules' `nodes` and `marks`. Attributes no rule writes are left out. */
  readonly serializer: MarkdownSerializer;
  /** Reads documents, by the rules' `tokens`, over markdown-it with the rules' `plugin`. */
  readonly parser: MarkdownParser;
  private readonly frontMatter: readonly FrontMatterRule[];
  /** The document with whitespace out of the marks the writer would move it out of: what it writes, and reads. */
  private readonly expel: (doc: Node) => Node;

  constructor(
    readonly schema: Schema,
    rules: readonly MarkdownRule[],
  ) {
    const nodes: Record<string, NodeSerializer> = {};
    const containers: Record<string, true | ((node: Node) => boolean)> = {};
    const marks: Record<string, MarkSerializerSpec> = {};
    const tokens: Record<string, ParseSpec> = {};
    const plugins: MarkdownItPlugin[] = [];
    const escapeAfter = new Map<string, RegExp>();
    // Highest priority first: the first rule for a name is the one kept.
    for (const rule of rules) {
      for (const [name, pattern] of Object.entries(rule.escapeAfter ?? {})) if (!escapeAfter.has(name)) escapeAfter.set(name, pattern);
      for (const [name, write] of Object.entries(rule.nodes ?? {})) if (schema.nodes[name]) nodes[name] ??= write;
      for (const [name, is] of Object.entries(rule.containers ?? {})) containers[name] ??= is;
      for (const [name, spec] of Object.entries(rule.marks ?? {})) if (schema.marks[name]) marks[name] ??= spec;
      for (const [type, spec] of Object.entries(rule.tokens ?? {})) if (inSchema(schema, spec)) tokens[type] ??= spec;
      for (const plugin of rule.plugins ?? []) if (!plugins.includes(plugin)) plugins.push(plugin);
    }
    // GitHub's Markdown: tables, strikethrough, autolinks, task lists and alerts, and inline HTML.
    const md = MarkdownIt({ html: true, linkify: true }).use(tasklist, { label: false }).use(taskItems).use(alert);
    for (const plugin of plugins) md.use(plugin);
    md.use(unknownTokens(schema, tokens)).use(excludedMarks(schema, tokens));
    const isContainer = (node: Node) => {
      const is = containers[node.type.name];
      return is === true || is?.(node) === true;
    };
    if (nodes.text) nodes.text = textWriter(nodes.text, escapeAfter);
    // prosemirror-markdown hands its options to the writers as they are: `writeContainer` reads `containers`.
    const options = { escapeExtraCharacters: escapes(rules), strict: false, containers: isContainer };
    this.serializer = new MarkdownSerializer(nodes, marks, options);
    this.parser = new MarkdownParser(schema, md, tokens);
    this.frontMatter = rules.flatMap((r) => (r.frontMatter ? [r.frontMatter] : []));
    this.expel = whitespaceExpeller(this.serializer);
  }

  /** `doc` as Markdown, front matter first when a rule writes some. */
  serialize(doc: Node): string {
    const data: Record<string, unknown> = Object.assign({}, ...this.frontMatter.map((r) => r.write?.(doc) ?? {}));
    const keys = Object.entries(data).filter(([, value]) => value !== undefined);
    const head = keys.length ? `---\n${keys.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n` : "";
    const body = this.serializer.serialize(this.expel(doc), { tightLists: true });
    return head + body + (body ? "\n" : "");
  }

  /**
   * Markdown as a document. Anything no rule reads is kept as text: an unknown block of HTML as a
   * code block, inline HTML as its text. Front matter (`frontMatterOf`) goes to the rules that read
   * it and is dropped otherwise.
   */
  parse(text: string): Node {
    const head = frontMatterOf(text);
    let doc = this.read(head ? text.slice(head.end) : text);
    const data = readFrontMatter(head?.yaml ?? "");
    for (const rule of this.frontMatter) if (rule.read) doc = rule.read(doc, data);
    return this.expel(doc);
  }

  /**
   * Markdown as part of a document, as a paste of it is: a slice open at both ends, holding none of
   * the blocks the schema puts before every document's content (a page's title). The rules that
   * read a whole document, front matter's, don't run, so a pasted `# Heading` is a heading.
   */
  parseSlice(text: string): Slice {
    return Slice.maxOpen(contentRead(this.expel(this.read(text))), true);
  }

  private read(text: string): Node {
    // A core rule can read the schema from `state.env.schema`.
    return this.parser.parse(text, { schema: this.schema });
  }
}

const built = new WeakMap<readonly MarkdownRule[], Markdown>();

/**
 * The editor's Markdown, from the rules its extension added (`markdownRule`), built once for its
 * configuration: `markdownOf(view.state).serialize(view.state.doc)`.
 */
export function markdownOf(state: EditorState): Markdown {
  const rules = markdownRule.get(state);
  if (!rules.length)
    throw editorError("markdown/no-rules", "This editor has no Markdown rules: its features bring them (`heading()`), or add some with `markdownRule.of`.");
  let markdown = built.get(rules);
  if (!markdown || markdown.schema !== state.schema) built.set(rules, (markdown = new Markdown(state.schema, rules)));
  return markdown;
}

/** `text` read by the editor's Markdown as a paste of it is (`Markdown.parseSlice`). */
export const markdownSlice = (state: EditorState, text: string): Slice => markdownOf(state).parseSlice(text);

/** Options for `markdownPaste`. */
export interface MarkdownPasteOptions {
  /** Whether pasted text is Markdown. Default `looksLikeMarkdown`. */
  test?: ((text: string) => boolean) | undefined;
}

const BLOCK = /^ {0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>\s?|```|~~~|:::|\$\$|\|.*\|\s*$|([-*_])(\s*\2){2,}\s*$)/m;
const INLINE = /\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;

/** Whether text reads as Markdown: a block's marker at the start of a line, or inline markup. */
export const looksLikeMarkdown = (text: string): boolean => BLOCK.test(text) || INLINE.test(text);

// ProseMirror tries the next parser, then its own, when one returns nothing, though the prop's type says a Slice.
const passOn = undefined as unknown as Slice;

/** Pasted plain text that reads as Markdown, read into blocks by the editor's Markdown. */
export function markdownPaste({ test = looksLikeMarkdown }: MarkdownPasteOptions = {}) {
  return plugin.of(
    new Plugin({
      props: {
        clipboardTextParser(text, $context, plain, view) {
          if (plain || isInCode($context) || !markdownRule.get(view.state).length || !test(text)) return passOn;
          // Open, so a single line of text joins the line it lands in, as pasted HTML does; a title
          // the schema adds to every document isn't part of what was pasted.
          return markdownSlice(view.state, text);
        },
      },
    }),
  );
}

/** The one textblock `slice` holds part of, open at both ends, or null. */
function partOfOne(slice: Slice): Node | null {
  let { content } = slice;
  for (let depth = 0; depth < Math.min(slice.openStart, slice.openEnd); depth++) {
    const only = content.childCount === 1 ? content.firstChild : null;
    if (!only || only.isTextblock) return only;
    content = only.content;
  }
  return null;
}

/**
 * Copied content on the clipboard's plain text as Markdown, written by the editor's Markdown. Part
 * of one block is its words with their marks, or a code block's or an equation's text, without the
 * block's syntax (`## `, a fence).
 */
export function markdownCopy() {
  return plugin.of(
    new Plugin({
      props: {
        clipboardTextSerializer(slice, view) {
          // An empty string leaves the text to ProseMirror.
          if (!markdownRule.get(view.state).length) return "";
          const markdown = markdownOf(view.state);
          const { schema } = markdown;
          const part = partOfOne(slice);
          let content = slice.content;
          if (part?.type.spec.code) return part.textContent;
          // Its words with their marks, as a paragraph's.
          if (part && schema.nodes.paragraph?.validContent(part.content)) content = Fragment.from(schema.nodes.paragraph.create(null, part.content));
          return markdown.serialize(schema.topNodeType.create(null, content)).replace(/\n$/, "");
        },
      },
    }),
  );
}

/**
 * Markdown on the clipboard both ways: copied content's plain text as Markdown (`markdownCopy`), and
 * pasted text that reads as Markdown read into blocks (`markdownPaste`, with `options`). Each
 * feature's Markdown rules say how its blocks read and write.
 */
export function markdown(options: MarkdownPasteOptions = {}): Extension {
  return [markdownCopy(), markdownPaste(options)];
}
