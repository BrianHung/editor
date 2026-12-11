import type { Node, Schema } from "prosemirror-model";
import { type Command, EditorState, Selection } from "prosemirror-state";
import { type Content, parseContent } from "./content";
import type { Extension } from "./extension";
import { resolve } from "./resolve";

/*
 * Thin helpers over ProseMirror's EditorState: there is no editor object of ours. Make a state from
 * extensions, then use it as ProseMirror does.
 */

/** Options for `createState`. */
export interface CreateStateOptions {
  /**
   * A schema to use rather than one made from the extension's nodes and marks, which must all be
   * in it: one a CRDT binding's document is in, so its node types are the editor's own.
   */
  schema?: Schema;
  /** What it holds. An empty document by default. A node in `schema` is used as it is. */
  content?: Content;
  /** Where the cursor starts. */
  selection?: "start" | "end";
}

/**
 * An `EditorState` with the schema and plugins the extension makes:
 * `new EditorView(place, { state: createState(extension, { content: "<p>Hi</p>" }) })`.
 */
export function createState(extension: Extension, { schema: given, content, selection }: CreateStateOptions = {}): EditorState {
  const { schema, plugins } = resolve(extension, given);
  const doc = content === undefined ? emptyDoc(schema) : parseContent(schema, content);
  const at = selection === "end" ? Selection.atEnd(doc) : selection === "start" ? Selection.atStart(doc) : undefined;
  return EditorState.create({ schema, plugins, doc, selection: at });
}

function emptyDoc(schema: Schema): Node {
  const doc = schema.topNodeType.createAndFill();
  if (!doc) throw new RangeError(`"${schema.topNodeType.name}" can't be made empty: its content needs a node that can't be made by itself.`);
  return doc;
}

/** Replace the whole document, in one undoable step. */
export function setContent(content: Content): Command {
  return (state, dispatch) => {
    const doc = parseContent(state.schema, content);
    dispatch?.(state.tr.replaceWith(0, state.doc.content.size, doc.content));
    return true;
  };
}
