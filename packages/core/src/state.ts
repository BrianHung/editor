import { DOMParser, DOMSerializer, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Selection } from "prosemirror-state";
import { resolveExtension } from "./config";
import type { Content } from "./extension";
import { editorError } from "./diagnostic";
import type { Extension } from "./facet";
import { serverDocument } from "#server-dom";

/*
 * Documents in and out: a node from a node, its JSON or HTML, and a node as HTML or text.
 */

const isNode = (content: Content): content is Node => typeof content === "object" && "nodeSize" in content && typeof content.nodeSize === "number";

/** The page's document, or on a server one of linkedom's, so HTML reads the same on both. */
function dom(what: string): Document {
  const found = typeof document === "undefined" ? serverDocument() : document;
  if (!found) throw editorError("core/no-dom", `${what} needs a DOM, and this build has none: pass the document as JSON instead.`);
  return found;
}

/**
 * A document in `schema` from a node, its JSON, or HTML (parsed by the schema's `parseDOM` rules,
 * on a server too, where a DOM of linkedom's reads it as a browser would). A node from another schema is carried over through its JSON when `schema` has
 * every type it uses; otherwise through its HTML, as a paste would bring it, so a block `schema`
 * lacks (a heading sent from a box that has them, drawn where there are none) comes in as the
 * nearest one it has, rather than throwing.
 */
export function parseContent(schema: Schema, content: Content): Node {
  if (typeof content === "string") {
    const el = dom("Parsing HTML").createElement("div");
    el.innerHTML = content;
    return DOMParser.fromSchema(schema).parse(el);
  }
  if (!isNode(content)) return schema.nodeFromJSON(content);
  if (content.type.schema === schema) return content;
  if (typesIn(content).every((name) => name in schema.nodes || name in schema.marks)) return schema.nodeFromJSON(content.toJSON());
  const el = dom("Carrying a node into a schema without all of its types").createElement("div");
  el.append(DOMSerializer.fromSchema(content.type.schema).serializeFragment(content.content, { document: el.ownerDocument }));
  return DOMParser.fromSchema(schema).parse(el);
}

/** The names of the node and mark types in `node`, itself included. */
function typesIn(node: Node): string[] {
  const names = new Set([node.type.name]);
  node.descendants((child) => {
    names.add(child.type.name);
    for (const mark of child.marks) names.add(mark.type.name);
  });
  return [...names];
}

/*
 * Thin helpers over ProseMirror's EditorState: there is no editor object of ours. Make a state from
 * extensions, then use it as ProseMirror does.
 */

/**
 * What a feature reads from a state, `characterCount.of(state)`, and when two values it read are the
 * same (`equal`, `Object.is` when absent): what a part that shows the value re-renders by, so
 * `useEditorState(characterCount.of)` needs no equality of its own.
 */
export interface Reader<T> {
  (state: EditorState): T;
  readonly equal?: ((a: T, b: T) => boolean) | undefined;
}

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
