import { defineFacet, definePlugin, type Extension } from "@editor-components/core";
import type { MarkdownIt } from "markdown-it";
import type { MarkdownSerializer, MarkdownSerializerState, ParseSpec } from "prosemirror-markdown";
import type { Node, Schema } from "prosemirror-model";

/** How a node is written: prosemirror-markdown's node serializer. */
export type NodeSerializer = (state: MarkdownSerializerState, node: Node, parent: Node, index: number) => void;

/** How a mark is written: prosemirror-markdown's mark spec, its `open` and `close` strings. */
export type MarkSerializerSpec = MarkdownSerializer["marks"][string];

/** A markdown-it plugin, as `md.use` takes it. Its core rules can read the schema being parsed into from `state.env.schema`. */
export type MarkdownItPlugin = (md: MarkdownIt) => void;

/** What a rule reads from and writes to front matter, the `---` block of `key: value` lines a file can start with. */
export interface FrontMatterRule {
  /** The keys to write for `doc`, or null for none. Values are written as JSON. */
  write?: (doc: Node) => Readonly<Record<string, unknown>> | null;
  /** The document with what the front matter says applied: its attributes, a title. Called once per parse, with every key read. */
  read?: (doc: Node, data: Readonly<Record<string, unknown>>) => Node;
}

/**
 * How some nodes and marks are written as Markdown and read back. Each package contributes the
 * rules for its own nodes with `defineMarkdown`, and a node of your own adds its rule the same way.
 * Names are node and mark names for `nodes` and `marks`, and markdown-it token names for `tokens`;
 * entries for a node or mark the schema doesn't have are left out.
 */
export interface MarkdownRule {
  /** How nodes are written, by node name. */
  nodes?: Readonly<Record<string, NodeSerializer>>;
  /** How marks are written, by mark name. */
  marks?: Readonly<Record<string, MarkSerializerSpec>>;
  /** How markdown-it's tokens become nodes and marks, by token name: prosemirror-markdown's `ParseSpec`. */
  tokens?: Readonly<Record<string, ParseSpec>>;
  /** markdown-it plugins that make the tokens: `tex` for `$…$`, a container for `:::callout`. */
  plugins?: readonly MarkdownItPlugin[];
  /** Characters escaped in text, so they aren't read back as syntax: `/\$/g` where `$` starts math. */
  escape?: RegExp;
  /** Front matter this rule reads and writes. */
  frontMatter?: FrontMatterRule;
}

/** The rules each schema was resolved with, for `toMarkdown(doc)` and `fromMarkdown(text, schema)`. */
const bySchema = new WeakMap<Schema, readonly MarkdownRule[]>();

/** Markdown rules, highest priority first. The first rule for a node, mark or token is the one used. */
export const markdownRules = defineFacet<MarkdownRule>({
  static: true,
  name: "markdownRules",
  // Read once the schema is known, so a document finds its rules through its schema.
  enables: definePlugin((ctx) => {
    bySchema.set(ctx.schema, ctx.facet(markdownRules));
    return [];
  }),
});

/** An extension that adds a Markdown rule: `defineMarkdown({ nodes: { callout: … }, tokens: { … } })`. */
export const defineMarkdown = (rule: MarkdownRule): Extension<never, never> => markdownRules.of(rule);

/** The rules `schema` was resolved with. */
export function rulesOf(schema: Schema): readonly MarkdownRule[] {
  const rules = bySchema.get(schema);
  if (!rules) throw new Error("This schema has no Markdown rules. Add each package's define*Markdown() to the extension the editor is made with.");
  return rules;
}
