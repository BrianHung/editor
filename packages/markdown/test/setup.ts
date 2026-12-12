import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { defineColumns } from "@editor-components/columns";
import { defineColumnsMarkdown } from "@editor-components/columns/markdown";
import { createState, type Extension, union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedMarkdown } from "@editor-components/embed/markdown";
import { defineBasicExtension } from "@editor-components/basic";
import { defineCallout } from "@editor-components/extensions/callout";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineMath } from "@editor-components/math";
import { defineMathMarkdown } from "@editor-components/math/markdown";
import { defineFile, defineImage, defineVideo } from "@editor-components/media";
import { defineMediaMarkdown } from "@editor-components/media/markdown";
import { defineMentions } from "@editor-components/mentions";
import { defineMentionsMarkdown } from "@editor-components/mentions/markdown";
import { defineMermaid } from "@editor-components/mermaid";
import { definePageAttrs, definePageTitle } from "@editor-components/page";
import { definePageMarkdown } from "@editor-components/page/markdown";
import { defineTable } from "@editor-components/table";
import { defineTableMarkdown } from "@editor-components/table/markdown";
import { defineTableOfContents } from "@editor-components/toc";
import { defineTableOfContentsMarkdown } from "@editor-components/toc/markdown";
import type { Mark, Node, Schema } from "prosemirror-model";
import { expect } from "vitest";
import { type Markdown, markdownOf } from "../src";

/** Every node and mark the packages define, and every package's Markdown rules. */
export const everything = (): Extension =>
  union(
    defineBasicExtension(),
    defineCallout(),
    defineMermaid(),
    defineMath(),
    defineTable(),
    defineImage(),
    defineVideo(),
    defineFile(),
    defineEmbed(),
    defineMentions(),
    defineColumns(),
    defineTableOfContents(),
    defineExtensionsMarkdown(),
    defineCodeBlockMarkdown(),
    defineMathMarkdown(),
    defineTableMarkdown(),
    defineMediaMarkdown(),
    defineEmbedMarkdown(),
    defineMentionsMarkdown(),
    defineColumnsMarkdown(),
    defineTableOfContentsMarkdown(),
  );

/** `everything`, as a page with a title and settings. */
export const page = (): Extension => union(definePageTitle(), definePageAttrs(), definePageMarkdown(), everything());

/** The Markdown of an editor made with `extension`. */
export const markdownFor = (extension: Extension): Markdown => markdownOf(createState(extension));

export const markdown = markdownFor(everything());
export const schema: Schema = markdown.schema;

type Child = Node | string;

/** A node builder over `schema`: `n("heading", { level: 2 }, "Hi")`. Strings are text. */
export function builders(s: Schema = schema) {
  const text = (value: string, ...marks: Mark[]) => s.text(value, marks);
  const kids = (children: Child[]) => children.map((c) => (typeof c === "string" ? s.text(c) : c));
  const n = (name: string, attrs: Record<string, unknown> | Child | null = null, ...children: Child[]): Node => {
    if (attrs !== null && (typeof attrs === "string" || "nodeSize" in (attrs as object))) return s.node(name, null, kids([attrs as Child, ...children]));
    return s.node(name, attrs as Record<string, unknown> | null, kids(children));
  };
  const m = (name: string, attrs: Record<string, unknown> | null = null) => s.mark(name, attrs);
  const doc = (...children: Node[]) => s.node("doc", null, children);
  const p = (...children: Child[]) => n("paragraph", null, ...children);
  return { n, m, text, doc, p };
}

/** `doc` written as Markdown and read back is `doc` again; returns the Markdown. */
export function roundTrips(doc: Node, m: Markdown = markdown): string {
  const written = m.serialize(doc);
  const back = m.parse(written);
  expect(back.toJSON(), `Markdown:\n${written}`).toEqual(doc.toJSON());
  return written;
}

/** `text` reads as `doc`, and `doc` writes as `text`: prosemirror-markdown's `same`. */
export function same(text: string, doc: Node, m: Markdown = markdown) {
  expect(m.parse(text).toJSON(), `Read:\n${text}`).toEqual(doc.toJSON());
  expect(m.serialize(doc)).toBe(text);
}
