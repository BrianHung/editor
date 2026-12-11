import { defineFacet, type Extension } from "@editor-components/core";
import type { MarkdownIt } from "markdown-it";
import type { MarkdownSerializer, MarkdownSerializerState, ParseSpec } from "prosemirror-markdown";
import type { Node } from "prosemirror-model";

/**
 * How a node is written: prosemirror-markdown's node serializer, also given the serializer, so that
 * part of a node can be written apart (`renderToString`).
 */
export type NodeSerializer = (state: MarkdownSerializerState, node: Node, parent: Node, index: number, serializer: MarkdownSerializer) => void;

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

/** Markdown rules, highest priority first. The first rule for a node, mark or token is the one used. */
export const markdownRules = defineFacet<MarkdownRule>({ static: true, name: "markdownRules" });

/** An extension that adds a Markdown rule: `defineMarkdown({ nodes: { callout: … }, tokens: { … } })`. */
export const defineMarkdown = (rule: MarkdownRule): Extension<never, never> => markdownRules.of(rule);
