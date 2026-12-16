import { DOMParser, DOMSerializer, type Node, type Schema } from "prosemirror-model";
import { htmlDocument } from "./html";
import { leafText } from "./text";
import { editorError } from "./diagnostic";

/*
 * Documents in and out: a node from a node, its JSON or HTML, and a node as HTML or text.
 */

/** Content: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

const isNode = (content: Content): content is Node => typeof content === "object" && "nodeSize" in content && typeof content.nodeSize === "number";

function dom(what: string): Document {
  if (typeof document === "undefined") throw editorError("core/no-dom", `${what} needs a DOM. On the server, pass the document as JSON instead.`);
  return document;
}

/**
 * A document in `schema` from a node, its JSON, or HTML (parsed by the schema's `parseDOM` rules,
 * so it needs a DOM). A node from another schema is carried over through its JSON.
 */
export function parseContent(schema: Schema, content: Content): Node {
  if (typeof content === "string") {
    const el = dom("Parsing HTML").createElement("div");
    el.innerHTML = content;
    return DOMParser.fromSchema(schema).parse(el);
  }
  if (isNode(content)) return content.type.schema === schema ? content : schema.nodeFromJSON(content.toJSON());
  return schema.nodeFromJSON(content);
}

/** Options for `getHTML`. */
export interface GetHTMLOptions {
  /** Writes the nodes and marks instead of the schema's own: one that inlines colors, say. */
  serializer?: DOMSerializer | undefined;
}

/**
 * A document as HTML, from its schema's `toDOM`. It works without a DOM too, so a server can render a
 * page read-only: `<div data-slot="editor-content" dangerouslySetInnerHTML={{ __html: getHTML(doc) }} />`.
 */
export function getHTML(doc: Node, { serializer = DOMSerializer.fromSchema(doc.type.schema) }: GetHTMLOptions = {}): string {
  if (typeof document === "undefined") {
    // A `toDOM` that makes real elements (rather than returning a spec) can't run here.
    const fragment = serializer.serializeFragment(doc.content, { document: htmlDocument });
    return String(fragment);
  }
  const el = document.createElement("div");
  el.append(serializer.serializeFragment(doc.content));
  return el.innerHTML;
}

/** A document's text, blocks `separator` apart (a blank line), leaves as their `leafText`. */
export function getText(doc: Node, separator = "\n\n"): string {
  return doc.textBetween(0, doc.content.size, separator, leafText);
}
