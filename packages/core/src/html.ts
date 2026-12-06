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

class Fragment {
  readonly nodeType: number = 11;
  readonly childNodes: (Element | Text)[] = [];
  appendChild<T extends Element | Text | Fragment>(child: T): T {
    if (child.nodeType === 11) this.childNodes.push(...(child as Fragment).childNodes);
    else this.childNodes.push(child as Element | Text);
    return child;
  }
  get innerHTML() {
    return this.childNodes.join("");
  }
  toString() {
    return this.innerHTML;
  }
}

class Element extends Fragment {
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

/** A stand-in `document` for `DOMSerializer`'s `{ document }` option, and the HTML of what it made. */
export const htmlDocument = {
  createElement: (tag: string) => new Element(tag),
  createElementNS: (_ns: string | null, tag: string) => new Element(tag),
  createTextNode: (text: string) => new Text(text),
  createDocumentFragment: () => new Fragment(),
};
