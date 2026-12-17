import { Facet } from "@editor-components/core";
import type { MarkdownIt } from "markdown-it";
import type { MarkdownSerializer, ParseSpec } from "prosemirror-markdown";
import type { Node } from "prosemirror-model";

/** How a node is written: prosemirror-markdown's node serializer. */
export type NodeSerializer = MarkdownSerializer["nodes"][string];

/** How a mark is written: prosemirror-markdown's mark spec, its `open` and `close` strings. */
export type MarkSerializerSpec = MarkdownSerializer["marks"][string];

/** A markdown-it plugin, as `md.use` takes it. Its core rules can read the schema being parsed into from `state.env.schema`. */
export type MarkdownItPlugin = (md: MarkdownIt) => void;

/** What a rule reads from and writes to front matter, the `---` block of `key: value` lines a file can start with. */
export interface FrontMatterRule {
  /** The keys to write for `doc`, or null for none. Values are written as JSON. */
  write?: ((doc: Node) => Readonly<Record<string, unknown>> | null) | undefined;
  /** The document with what the front matter says applied: its attributes, a title. Called once per parse, with every key read. */
  read?: ((doc: Node, data: Readonly<Record<string, unknown>>) => Node) | undefined;
}

/**
 * How some nodes and marks are written as Markdown and read back. A rule for a node or mark the
 * schema doesn't have is left out.
 */
export interface MarkdownRule {
  /** How nodes are written, by node name. */
  nodes?: Readonly<Record<string, NodeSerializer>> | undefined;
  /**
   * The nodes `nodes` writes as containers (`writeContainer`), by node name: `true`, or whether this
   * one is. A container holding one takes a longer fence.
   */
  containers?: Readonly<Record<string, true | ((node: Node) => boolean)>> | undefined;
  /** How marks are written, by mark name. */
  marks?: Readonly<Record<string, MarkSerializerSpec>> | undefined;
  /** How markdown-it's tokens become nodes and marks, by token name: prosemirror-markdown's `ParseSpec`. */
  tokens?: Readonly<Record<string, ParseSpec>> | undefined;
  /** markdown-it plugins that make the tokens: `tex` for `$…$`, a container for `:::callout`. */
  plugins?: readonly MarkdownItPlugin[] | undefined;
  /** Characters escaped in text, so they aren't read back as syntax: `/\$/g` where `$` starts math. */
  escape?: RegExp | undefined;
  /**
   * A character escaped, as a character reference, at the start of text right after a node, by node
   * name: `{ math_inline: /\d/ }`, where a digit after an equation's closing `$` would keep it open.
   */
  escapeAfter?: Readonly<Record<string, RegExp>> | undefined;
  /** Front matter this rule reads and writes. */
  frontMatter?: FrontMatterRule | undefined;
}

/** Markdown rules, highest priority first. The first rule for a node, mark or token is the one used. */
export const markdownRules = Facet.define<MarkdownRule>({ name: "markdownRules" });

export { delimiterFlanks, type Flank } from "./markers";
export {
  type AttrValue,
  closedBefore,
  closingToken,
  container,
  formatAttrs,
  type HtmlElementOptions,
  htmlElement,
  htmlTag,
  inlineMarkdown,
  leafContainer,
  parseAttrs,
  skipBlankLine,
  tokenAttrs,
  writeContainer,
} from "./syntax";
export type { MarkdownSerializerState, ParseSpec } from "prosemirror-markdown";
export type { StateCore, Token } from "markdown-it";
