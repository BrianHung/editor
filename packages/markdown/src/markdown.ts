import { alert } from "@mdit/plugin-alert";
import { tasklist } from "@mdit/plugin-tasklist";
import { editorError, facetValue } from "@editor-components/core";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import { MarkdownParser, MarkdownSerializer, type ParseSpec } from "prosemirror-markdown";
import { Fragment, type Mark, type Node, type Schema, Slice } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { startsLine } from "./syntax";
import { type FrontMatterRule, type MarkdownItPlugin, type MarkdownRule, type MarkSerializerSpec, markdownRules, type NodeSerializer } from "./rules";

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
      data[key] = value.replace(/^'(.*)'$/, "$1");
    }
  }
  return data;
}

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

/** A parse state's open node, whose marks the next text gets. */
interface ParseFrame {
  marks: readonly Mark[];
}
/** What a `MarkdownParser` calls for each token (`@internal` in prosemirror-markdown's types). */
type TokenHandler = (state: { top(): ParseFrame }, token: Token, tokens: Token[], index: number) => void;

/** `parser`'s token handlers, which prosemirror-markdown's types leave out (`@internal`). */
const handlersOf = (parser: MarkdownParser) => (parser as unknown as { tokenHandlers: Record<string, TokenHandler> }).tokenHandlers;

/**
 * Has `parser` put back, where a mark's token closes, the marks it excluded where it opened.
 * prosemirror-markdown opens a mark with `addToSet`, which drops the marks it excludes, and closes it
 * with `removeFromSet`, which doesn't restore them: inline code (`excludes: "_"`) in bold read the
 * rest of the bold as plain text (`**Run `npm i` first**`).
 */
function restoreExcludedMarks(parser: MarkdownParser, tokens: Readonly<Record<string, ParseSpec>>): void {
  const { schema } = parser;
  const handlers = handlersOf(parser);
  // The marks each open token dropped, innermost last, per parse.
  const dropped = new WeakMap<object, (readonly Mark[])[]>();
  const open =
    (handle: TokenHandler): TokenHandler =>
    (state, ...rest) => {
      const before = state.top().marks;
      handle(state, ...rest);
      const after = state.top().marks;
      const stack = dropped.get(state) ?? [];
      dropped.set(state, stack);
      stack.push(before.filter((mark) => !mark.isInSet(after)));
    };
  const close =
    (handle: TokenHandler): TokenHandler =>
    (state, ...rest) => {
      handle(state, ...rest);
      const top = state.top();
      for (const mark of dropped.get(state)?.pop() ?? []) top.marks = mark.addToSet(top.marks);
    };
  const wrap = (type: string, around: (handle: TokenHandler) => TokenHandler) => {
    const handle = handlers[type];
    if (handle) handlers[type] = around(handle);
  };
  for (const [type, spec] of Object.entries(tokens)) {
    const markType = spec.mark ? schema.marks[spec.mark] : undefined;
    if (!markType || !Object.values(schema.marks).some((other) => other !== markType && markType.excludes(other))) continue;
    if (spec.noCloseToken || type === "code_inline") wrap(type, (handle) => close(open(handle)));
    else {
      wrap(`${type}_open`, open);
      wrap(`${type}_close`, close);
    }
  }
}

/** A whitespace-only run of text. */
const isBlank = (node: Node | undefined) => !!node?.isText && !/\S/.test(node.text ?? "");

/** `content` with whitespace at either end of a run of an `expels` mark taken out of it. */
function expelFrom(content: Fragment, expels: (mark: Mark) => boolean): Fragment {
  // Each text split where its whitespace starts and ends, so a run's edges are pieces of their own.
  const pieces: Node[] = [];
  content.forEach((child) => {
    if (!child.isText || !child.marks.some(expels)) return void pieces.push(child);
    const [, ...parts] = /^(\s*)([\s\S]*?)(\s*)$/.exec(child.text ?? "") ?? [];
    for (const text of parts) if (text) pieces.push(child.type.schema.text(text, child.marks));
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
function expelWhitespace(node: Node, expels: (mark: Mark) => boolean): Node {
  if (node.isLeaf) return node;
  const content = node.isTextblock ? expelFrom(node.content, expels) : node.content;
  const children: Node[] = [];
  content.forEach((child) => void children.push(node.isTextblock ? child : expelWhitespace(child, expels)));
  const next = Fragment.fromArray(children);
  return next.eq(node.content) ? node : node.copy(next);
}

/** A schema's Markdown: a `MarkdownSerializer` and a `MarkdownParser` built from rules. */
export class Markdown {
  /** Writes documents, by the rules' `nodes` and `marks`. Attributes no rule writes are left out. */
  readonly serializer: MarkdownSerializer;
  /** Reads documents, by the rules' `tokens`, over markdown-it with the rules' `plugins`. */
  readonly parser: MarkdownParser;
  private readonly frontMatter: readonly FrontMatterRule[];
  /** Whether a mark's writer moves whitespace at its ends out of it. */
  private readonly expels: (mark: Mark) => boolean;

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
    md.use(unknownTokens(schema, tokens));
    const isContainer = (node: Node) => {
      const is = containers[node.type.name];
      return is === true || is?.(node) === true;
    };
    if (nodes.text) nodes.text = textWriter(nodes.text, escapeAfter);
    // prosemirror-markdown hands its options to the writers as they are: `writeContainer` reads `containers`.
    const options = { escapeExtraCharacters: escapes(rules), strict: false, containers: isContainer };
    this.serializer = new MarkdownSerializer(nodes, marks, options);
    this.parser = new MarkdownParser(schema, md, tokens);
    restoreExcludedMarks(this.parser, tokens);
    this.frontMatter = rules.flatMap((r) => (r.frontMatter ? [r.frontMatter] : []));
    this.expels = (mark) => !!marks[mark.type.name]?.expelEnclosingWhitespace;
  }

  /** `doc` as Markdown, front matter first when a rule writes some. */
  serialize(doc: Node): string {
    const data: Record<string, unknown> = Object.assign({}, ...this.frontMatter.map((r) => r.write?.(doc) ?? {}));
    const keys = Object.entries(data).filter(([, value]) => value !== undefined);
    const head = keys.length ? `---\n${keys.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n` : "";
    const body = this.serializer.serialize(expelWhitespace(doc, this.expels), { tightLists: true });
    return head + body + (body ? "\n" : "");
  }

  /**
   * Markdown as a document. Anything no rule reads is kept as text: an unknown block of HTML as a
   * code block, inline HTML as its text. Front matter (`frontMatterOf`) goes to the rules that read
   * it and is dropped otherwise.
   */
  parse(text: string): Node {
    const head = frontMatterOf(text);
    // A core rule can read the schema from `state.env.schema`.
    let doc = this.parser.parse(head ? text.slice(head.end) : text, { schema: this.schema });
    const data = readFrontMatter(head?.yaml ?? "");
    for (const rule of this.frontMatter) if (rule.read) doc = rule.read(doc, data);
    return doc;
  }
}

const built = new WeakMap<readonly MarkdownRule[], Markdown>();

/**
 * The editor's Markdown, from the rules its extension added (`markdownRules`), built once for its
 * configuration: `markdownOf(view.state).serialize(view.state.doc)`.
 */
export function markdownOf(state: EditorState): Markdown {
  const rules = facetValue(state, markdownRules);
  if (!rules.length) throw editorError("markdown/no-rules", "This editor has no Markdown rules. Add each package's define*Markdown() to its extension.");
  let markdown = built.get(rules);
  if (!markdown || markdown.schema !== state.schema) built.set(rules, (markdown = new Markdown(state.schema, rules)));
  return markdown;
}

/** `text` read by the editor's Markdown as a paste of it is: a slice open at both ends, without a title the schema adds. */
export const markdownSlice = (state: EditorState, text: string): Slice => Slice.maxOpen(contentRead(markdownOf(state).parse(text)), true);
