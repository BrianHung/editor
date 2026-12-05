import { DOMParser, DOMSerializer, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Selection } from "prosemirror-state";
import type { Extension } from "./extension";
import { resolve } from "./resolve";

/*
 * Thin helpers over ProseMirror's EditorState and EditorView: there is no editor object of ours.
 * Make a state from extensions, then use it as ProseMirror does.
 */

/** Content: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

/** A document in `schema` from a node, its JSON, or HTML (parsed by the schema's `parseDOM` rules). */
export function parseContent(schema: Schema, content: Content): Node {
  if (typeof content === "string") {
    const el = document.createElement("div");
    el.innerHTML = content;
    return DOMParser.fromSchema(schema).parse(el);
  }
  if (typeof (content as Node).nodeSize === "number") return content as Node;
  return schema.nodeFromJSON(content);
}

export interface CreateStateOptions {
  /** What it holds. An empty document by default. */
  content?: Content;
  /** Where the cursor starts. */
  selection?: "start" | "end";
}

/**
 * An `EditorState` with the schema and plugins the extension makes:
 * `new EditorView(place, { state: createState(extension, { content: "<p>Hi</p>" }) })`.
 */
export function createState(extension: Extension, { content, selection }: CreateStateOptions = {}): EditorState {
  const { schema, plugins } = resolve(extension);
  const state = EditorState.create({ schema, plugins, doc: content === undefined ? undefined : parseContent(schema, content) });
  if (!selection) return state;
  return state.apply(state.tr.setSelection(selection === "start" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc)));
}

/**
 * Commands as one: each sees the state the one before left, they make one transaction, so undo
 * takes them back together, and if one doesn't apply, none do.
 * `sequence(toggleBold(), setLink(url))(view.state, view.dispatch)`.
 */
export function sequence(...commands: Command[]): Command {
  return (state, dispatch, view) => {
    const tr = state.tr;
    // A state that reads from the shared transaction, so later commands see earlier ones' changes.
    const current = new Proxy(state, {
      get: (target, key) => {
        if (key === "tr") return tr;
        if (key === "doc") return tr.doc;
        if (key === "selection") return tr.selection;
        if (key === "storedMarks") return tr.storedMarks ?? (tr.docChanged || tr.selectionSet ? null : state.storedMarks);
        return Reflect.get(target, key);
      },
    });
    if (!commands.every((command) => command(current, dispatch && (() => {}), view))) return false;
    if (dispatch && (tr.docChanged || tr.selectionSet || tr.storedMarksSet)) dispatch(tr);
    return true;
  };
}

/** Replace the whole document, in one undoable step. */
export function setContent(content: Content): Command {
  return (state, dispatch) => {
    const doc = parseContent(state.schema, content);
    dispatch?.(state.tr.replaceWith(0, state.doc.content.size, doc.content));
    return true;
  };
}

/** A document as HTML, from its schema's `toDOM`. */
export function getHTML(doc: Node): string {
  const el = document.createElement("div");
  el.append(DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content));
  return el.innerHTML;
}

/** A document's text, blocks separated by `separator` (a blank line), line breaks as newlines. */
export function getText(doc: Node, separator = "\n\n"): string {
  return doc.textBetween(0, doc.content.size, separator, "\n");
}
