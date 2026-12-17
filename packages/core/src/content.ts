import { DOMParser, DOMSerializer, Fragment, type Node, type ResolvedPos, type Schema, Slice } from "prosemirror-model";
import { type Command, EditorState, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { editorError } from "./diagnostic";
import type { Extension } from "./facet";
import { resolveExtension } from "./config";

/**
 * 12 random hex characters, from `getRandomValues`, which works on plain-http pages too, where
 * `randomUUID` doesn't: an id for a block, a suggestion or an upload.
 */
export const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** A leaf's text for `Node.textBetween`: its `leafText`, or a newline for the schema's line break. */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");

/** Whether `$pos` is in a code textblock (`spec.code`), whose text is plain: no marks, input rules or rich paste. */
export const isInCode = ($pos: ResolvedPos): boolean => !!$pos.parent.type.spec.code;

/**
 * `text` as a slice of paragraphs, a line each, blank lines kept: ProseMirror's plain-text paste
 * merges them. Open at both ends, so its first and last lines join the text around them. Empty in a
 * schema without paragraphs.
 */
export function textSlice(schema: Schema, text: string): Slice {
  const { paragraph } = schema.nodes;
  if (!paragraph) return Slice.empty;
  const lines = text.split(/\r\n?|\n/).map((line) => paragraph.create(null, line ? schema.text(line) : null));
  return new Slice(Fragment.from(lines), 1, 1);
}

/**
 * Paste `slice` as one line of its text, for a one-line textblock such as a caption (in its
 * `handlePaste`): blocks pasted in it would carry its tail out as paragraphs. False when the slice
 * is inline already, which pastes as it is.
 */
export function pasteOneLine(view: EditorView, slice: Slice): boolean {
  if (!slice.content.firstChild?.isBlock) return false;
  const line = slice.content
    // A hard break is a line too, so its words stay apart.
    .textBetween(0, slice.content.size, "\n", (leaf) => leaf.type.spec.leafText?.(leaf) ?? "\n")
    .trim()
    .replace(/\s*\n\s*/g, " ");
  const tr = line ? view.state.tr.insertText(line) : view.state.tr.deleteSelection();
  view.dispatch(tr.setMeta("paste", true).setMeta("uiEvent", "paste").scrollIntoView());
  return true;
}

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

/*
 * Thin helpers over ProseMirror's EditorState: there is no editor object of ours. Make a state from
 * extensions, then use it as ProseMirror does.
 */

/** Options for `createState`. */
export interface CreateStateOptions {
  /** The schema, which must hold the extension's nodes and marks. Made from them by default. */
  schema?: Schema | undefined;
  /** The document. Defaults to an empty one. */
  content?: Content | undefined;
  /** Where the cursor starts. */
  selection?: "start" | "end" | undefined;
}

/** An `EditorState` with the schema and plugins `extension` makes. */
export function createState(extension: Extension, { schema: given, content, selection }: CreateStateOptions = {}): EditorState {
  const { schema, plugins } = resolveExtension(extension, { schema: given });
  const doc = content === undefined ? emptyDoc(schema) : parseContent(schema, content);
  if (selection === undefined) return EditorState.create({ schema, plugins, doc });
  return EditorState.create({ schema, plugins, doc, selection: selection === "end" ? Selection.atEnd(doc) : Selection.atStart(doc) });
}

function emptyDoc(schema: Schema): Node {
  const doc = schema.topNodeType.createAndFill();
  if (!doc)
    throw editorError("core/no-empty-doc", `"${schema.topNodeType.name}" can't be made empty: its content needs a node that can't be made by itself.`, {
      kind: RangeError,
    });
  return doc;
}

/** Replace the whole document, in one undoable step. */
export function setContent(content: Content): Command {
  return (state, dispatch) => {
    if (!dispatch) return true;
    const doc = parseContent(state.schema, content);
    const tr = state.tr.replaceWith(0, state.doc.content.size, doc.content);
    for (const [name, value] of Object.entries(doc.attrs)) if (value !== state.doc.attrs[name]) tr.setDocAttribute(name, value);
    dispatch(tr);
    return true;
  };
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
export const htmlDocument = stringDocument as unknown as Document;
