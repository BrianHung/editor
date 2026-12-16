import type { Node, Schema } from "prosemirror-model";
import { type Command, EditorState, Selection } from "prosemirror-state";
import { type Content, parseContent } from "./content";
import type { Extension } from "./extension";
import { resolveExtension } from "./resolve";
import { editorError } from "./diagnostic";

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
