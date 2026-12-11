import { alert } from "@mdit/plugin-alert";
import { tasklist } from "@mdit/plugin-tasklist";
import { facetValue } from "@editor-components/core";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import { MarkdownParser, MarkdownSerializer, type ParseSpec } from "prosemirror-markdown";
import type { Fragment, Node, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { noteWriters } from "./syntax";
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

/**
 * What a parsed document's text read as: its content, less the nodes the schema puts in front of any
 * content (a page's empty title), which belong to the document, not to what was read.
 */
export function contentRead(doc: Node): Fragment {
  // The longest run of leading children that is only what the schema fills in before the rest.
  for (let i = doc.childCount - 1, offset = doc.content.size; i > 0; i--) {
    offset -= doc.child(i).nodeSize;
    const rest = doc.content.cut(offset);
    if (doc.type.contentMatch.fillBefore(rest)?.eq(doc.content.cut(0, offset))) return rest;
  }
  return doc.content;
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
 * A schema's Markdown: prosemirror-markdown's `MarkdownSerializer` and `MarkdownParser`, built from
 * Markdown rules, highest priority first, with the front matter they read and write. GitHub's
 * Markdown where it has the syntax; containers (`:::callout`) and inline HTML (`<u>`) where it has
 * none. An editor's is `markdownOf(state)`, from the rules its extension added (each package's
 * `define*Markdown()`); `new Markdown(schema, rules)` builds one from rules of your own.
 */
export class Markdown {
  /** Writes documents, by the rules' `nodes` and `marks`. Attributes no rule writes are left out. */
  readonly serializer: MarkdownSerializer;
  /** Reads documents, by the rules' `tokens`, over markdown-it with the rules' `plugins`. */
  readonly parser: MarkdownParser;
  private readonly frontMatter: readonly FrontMatterRule[];

  constructor(
    readonly schema: Schema,
    rules: readonly MarkdownRule[],
  ) {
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
    this.serializer = serializer;
    this.parser = new MarkdownParser(schema, md, tokens);
    this.frontMatter = rules.flatMap((r) => (r.frontMatter ? [r.frontMatter] : []));
  }

  /** `doc` as Markdown, front matter first when a rule writes some. */
  serialize(doc: Node): string {
    const data: Record<string, unknown> = Object.assign({}, ...this.frontMatter.map((r) => r.write?.(doc) ?? {}));
    const keys = Object.entries(data).filter(([, value]) => value !== undefined);
    const head = keys.length ? `---\n${keys.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n` : "";
    const body = this.serializer.serialize(doc, { tightLists: true });
    return head + body + (body ? "\n" : "");
  }

  /**
   * Markdown as a document. Anything no rule reads is kept as text: an unknown block of HTML as a
   * code block, inline HTML as its text. Front matter goes to the rules that read it and is dropped
   * otherwise.
   */
  parse(text: string): Node {
    const head = FRONT_MATTER.exec(text);
    // A core rule can read the schema from `state.env.schema`.
    let doc = this.parser.parse(head ? text.slice(head[0].length) : text, { schema: this.schema });
    const data = readFrontMatter(head?.[1] ?? "");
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
  if (!rules.length) throw new Error("This editor has no Markdown rules. Add each package's define*Markdown() to its extension.");
  let markdown = built.get(rules);
  if (!markdown || markdown.schema !== state.schema) built.set(rules, (markdown = new Markdown(state.schema, rules)));
  return markdown;
}
