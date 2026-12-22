// Writing a document out: as HTML, from its schema's `toDOM`, and as plain text. HTML is written
// without a DOM too, through a stand-in document whose fragments print themselves, so a server can
// render a page.
import { DOMSerializer, type Node } from "prosemirror-model";
import { leafText } from "./content";

/** Options for `htmlOf`. */
export interface HTMLOptions {
  /** Writes the nodes and marks instead of the schema's own: one that inlines colors, say. */
  serializer?: DOMSerializer | undefined;
}

/**
 * A document as HTML, from its schema's `toDOM`. It works without a DOM too, so a server can render a
 * page read-only: `<div data-slot="editor-content" dangerouslySetInnerHTML={{ __html: htmlOf(doc) }} />`.
 */
export function htmlOf(doc: Node, { serializer = DOMSerializer.fromSchema(doc.type.schema) }: HTMLOptions = {}): string {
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
export function textOf(doc: Node, separator = "\n\n"): string {
  return doc.textBetween(0, doc.content.size, separator, leafText);
}

/*
 * Just enough of a document for ProseMirror's DOMSerializer to write HTML where there is no DOM (a
 * server rendering a page read-only): elements, text and fragments, written out as a string.
 */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const escapeText = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (value: string) => escapeText(value).replace(/"/g, "&quot;");

class Text {
  readonly nodeType = 3;
  constructor(readonly data: string) {}
  toString() {
    return escapeText(this.data);
  }
}

class StubFragment {
  readonly nodeType: number = 11;
  readonly childNodes: (Element | Text)[] = [];
  appendChild<T extends Element | Text | StubFragment>(child: T): T {
    const node: Element | Text | StubFragment = child;
    if (node instanceof Element || node instanceof Text) this.childNodes.push(node);
    else this.childNodes.push(...node.childNodes);
    return child;
  }
  get innerHTML() {
    return this.childNodes.join("");
  }
  toString() {
    return this.innerHTML;
  }
}

class Element extends StubFragment {
  override readonly nodeType = 1;
  readonly attributes = new Map<string, string>();
  constructor(readonly tagName: string) {
    super();
  }
  setAttribute(name: string, value: unknown) {
    this.attributes.set(name, String(value));
  }
  setAttributeNS(_ns: string | null, name: string, value: unknown) {
    this.setAttribute(name, value);
  }
  override toString() {
    const attrs = [...this.attributes].map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join("");
    return VOID.has(this.tagName) ? `<${this.tagName}${attrs}>` : `<${this.tagName}${attrs}>${this.innerHTML}</${this.tagName}>`;
  }
}

const stringDocument = {
  createElement: (tag: string) => new Element(tag),
  createElementNS: (_ns: string | null, tag: string) => new Element(tag),
  createTextNode: (text: string) => new Text(text),
  createDocumentFragment: () => new StubFragment(),
};

/**
 * A stand-in `document` for `DOMSerializer`'s `{ document }` option, whose fragments print as HTML. It has
 * only the four methods DOMSerializer calls, which `Document`'s type can't be told.
 */
const htmlDocument = stringDocument as unknown as Document;
