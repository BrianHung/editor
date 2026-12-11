import { alert } from "@mdit/plugin-alert";
import { tasklist } from "@mdit/plugin-tasklist";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import { MarkdownParser, MarkdownSerializer, type ParseSpec } from "prosemirror-markdown";
import type { Node, Schema } from "prosemirror-model";
import { noteWriters } from "./syntax";
import { type FrontMatterRule, type MarkdownItPlugin, type MarkdownRule, type MarkSerializerSpec, type NodeSerializer, rulesOf } from "./rules";

/** A schema's rules made into a serializer and a parser, once. */
interface Compiled {
  serializer: MarkdownSerializer;
  parser: MarkdownParser;
  frontMatter: readonly FrontMatterRule[];
  /** markdown-it with the rules' plugins: the parser's own tokenizer. */
  md: ReturnType<typeof MarkdownIt>;
  /** The parser's token specs over a tokenizer that hands back the tokens it is given: tokens already made into nodes. */
  fromTokens: (tokens: Token[]) => Node;
}

const compiled = new WeakMap<readonly MarkdownRule[], Compiled>();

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

/**
 * What no rule reads is kept as text rather than refused: an element no rule knows is unwrapped,
 * its content kept; a block of HTML or other source becomes a code block (or a paragraph, with no
 * code blocks); inline HTML and other inline source become their text, delimiters and all (`$x$`
 * in a schema with no inline math). HTML comments are dropped.
 * Inline content left where a block must be is put in a paragraph.
 */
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
      for (const token of state.tokens) {
        if (token.type === "inline") {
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

/** Characters every rule asks to escape, as one pattern. */
function escapes(rules: readonly MarkdownRule[]): RegExp {
  // Inline HTML is read, so a `<` that would start a tag is escaped.
  const sources = ["<(?=[A-Za-z/!?])", ...rules.flatMap((r) => (r.escape ? [r.escape.source] : []))];
  return new RegExp(sources.map((s) => `(?:${s})`).join("|"), "g");
}

function compile(schema: Schema, rules: readonly MarkdownRule[]): Compiled {
  let done = compiled.get(rules);
  if (done) return done;
  const nodes: Record<string, NodeSerializer> = {};
  const marks: Record<string, MarkSerializerSpec> = {};
  const tokens: Record<string, ParseSpec> = {};
  const plugins: MarkdownItPlugin[] = [];
  // Highest priority first: the first rule for a name is the one kept.
  for (const rule of rules) {
    for (const [name, write] of Object.entries(rule.nodes ?? {})) if (schema.nodes[name]) nodes[name] ??= write;
    for (const [name, spec] of Object.entries(rule.marks ?? {})) if (schema.marks[name]) marks[name] ??= spec;
    for (const [type, spec] of Object.entries(rule.tokens ?? {})) if (inSchema(schema, spec)) tokens[type] ??= spec;
    for (const plugin of rule.plugins ?? []) if (!plugins.includes(plugin)) plugins.push(plugin);
  }
  // GitHub's Markdown: tables, strikethrough, autolinks, task lists and alerts, and inline HTML.
  const md = MarkdownIt({ html: true, linkify: true }).use(tasklist, { label: false }).use(alert);
  for (const plugin of plugins) md.use(plugin);
  md.use(unknownTokens(schema, tokens));
  const serializer: MarkdownSerializer = new MarkdownSerializer(
    noteWriters(nodes, () => serializer),
    marks,
    { escapeExtraCharacters: escapes(rules), strict: false },
  );
  // A second markdown-it whose parse is the tokens handed to it, so tokens already made (a stream's
  // blocks, one at a time) become nodes by the same specs.
  let given: Token[] = [];
  const replay = MarkdownIt();
  replay.parse = () => given;
  const replayed = new MarkdownParser(schema, replay, tokens);
  const fromTokens = (list: Token[]) => {
    given = list;
    try {
      return replayed.parse("");
    } finally {
      given = [];
    }
  };
  done = {
    serializer,
    parser: new MarkdownParser(schema, md, tokens),
    frontMatter: rules.flatMap((r) => (r.frontMatter ? [r.frontMatter] : [])),
    md,
    fromTokens,
  };
  compiled.set(rules, done);
  return done;
}

/** @internal The markdown-it and token conversion `schema`'s rules make, for `streamMarkdown`. */
export function compiledFor(schema: Schema): Pick<Compiled, "md" | "fromTokens"> {
  return compile(schema, rulesOf(schema));
}

const FRONT_MATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/** Front matter's `key: value` lines; a value that is JSON is read as JSON, anything else as text. */
function readFrontMatter(text: string): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const line of text.split(/\r?\n/)) {
    const [, key, value] = /^([\w-]+)\s*:\s*(.*?)\s*$/.exec(line) ?? [];
    if (key === undefined || value === undefined) continue;
    try {
      data[key] = JSON.parse(value);
    } catch {
      data[key] = value.replace(/^'(.*)'$/, "$1");
    }
  }
  return data;
}

/**
 * `doc` as Markdown, written by the rules the editor's extension added (each package's
 * `define*Markdown()`). GitHub's Markdown where it has the syntax; containers (`:::callout`) and
 * inline HTML (`<u>`) where it has none. Attributes no rule writes are left out.
 */
export function toMarkdown(doc: Node): string {
  const { serializer, frontMatter } = compile(doc.type.schema, rulesOf(doc.type.schema));
  const data: Record<string, unknown> = Object.assign({}, ...frontMatter.map((r) => r.write?.(doc) ?? {}));
  const keys = Object.entries(data).filter(([, value]) => value !== undefined);
  const head = keys.length ? `---\n${keys.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n` : "";
  const body = serializer.serialize(doc, { tightLists: true });
  return head + body + (body ? "\n" : "");
}

/**
 * Markdown as a document in `schema`, read by the rules the editor's extension added. Anything no
 * rule reads is kept as text: an unknown block of HTML as a code block, inline HTML as its text.
 * Front matter goes to the rules that read it and is dropped otherwise.
 */
export function fromMarkdown(text: string, schema: Schema): Node {
  const { parser, frontMatter } = compile(schema, rulesOf(schema));
  const head = FRONT_MATTER.exec(text);
  // A core rule can read the schema from `state.env.schema`.
  let doc = parser.parse(head ? text.slice(head[0].length) : text, { schema });
  const data = readFrontMatter(head?.[1] ?? "");
  for (const rule of frontMatter) if (rule.read) doc = rule.read(doc, data);
  return doc;
}
