import { alert } from "@mdit/plugin-alert";
import { tasklist } from "@mdit/plugin-tasklist";
import { facetValue } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

import MarkdownIt from "markdown-it";
import { MarkdownParser, MarkdownSerializer, type ParseSpec } from "prosemirror-markdown";
import { type Fragment, type Node, type Schema, Slice } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { frontMatterOf, readFrontMatter } from "./front-matter";
import { inSchema, restoreExcludedMarks, taskItems, unknownTokens } from "./parse";
import { type FrontMatterRule, type MarkdownItPlugin, type MarkdownRule, type MarkSerializerSpec, markdownRules, type NodeSerializer } from "./rules";
import { escapes, textWriter, whitespaceExpeller } from "./serialize";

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
  /** Reads documents, by the rules' `tokens`, over markdown-it with the rules' `plugins`. */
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
    // A core rule can read the schema from `state.env.schema`.
    let doc = this.parser.parse(head ? text.slice(head.end) : text, { schema: this.schema });
    const data = readFrontMatter(head?.yaml ?? "");
    for (const rule of this.frontMatter) if (rule.read) doc = rule.read(doc, data);
    return this.expel(doc);
  }
}

const built = new WeakMap<readonly MarkdownRule[], Markdown>();

/**
 * The editor's Markdown, from the rules its extension added (`markdownRules`), built once for its
 * configuration: `markdownOf(view.state).serialize(view.state.doc)`.
 */
export function markdownOf(state: EditorState): Markdown {
  const rules = facetValue(state, markdownRules);
  if (!rules.length)
    throw editorError("markdown/no-rules", "This editor has no Markdown rules: its features bring them (`heading()`), or add some with `markdownRules.of`.");
  let markdown = built.get(rules);
  if (!markdown || markdown.schema !== state.schema) built.set(rules, (markdown = new Markdown(state.schema, rules)));
  return markdown;
}

/** `text` read by the editor's Markdown as a paste of it is: a slice open at both ends, without a title the schema adds. */
export const markdownSlice = (state: EditorState, text: string): Slice => Slice.maxOpen(contentRead(markdownOf(state).parse(text)), true);
