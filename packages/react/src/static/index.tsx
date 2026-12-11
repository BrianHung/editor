import { addEffects, type Extension, createState, parseContent, remote, resolve } from "@editor-components/core";
import { ProseMirror, reactKeys } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { DecorationSource } from "prosemirror-view";
import { type ReactNode, useMemo, useState } from "react";
import { createEditorStore, EditorContext } from "../context";

/** Props for `Editor.Static`. */
export interface StaticProps {
  /**
   * What the document is drawn with: its nodes, marks and React node views, the same extension an
   * editor of it is made with. Read once. Every `Editor.Static` given the same extension value
   * shares one schema, so make it once (outside the component, or in `useState`), not per render.
   */
  extension: Extension;
  /** A schema to use rather than one made from the extension (`createState`'s `schema`). Read once. */
  schema?: Schema;
  /**
   * The document: a ProseMirror node or its JSON. A new value is drawn as the difference from the
   * last, so the blocks that didn't change keep their elements, and their node views their state.
   */
  content: Node | Record<string, unknown>;
  /** ProseMirror's `decorations` prop: decorations to draw, from the state drawn. */
  decorations?: (state: EditorState) => DecorationSource | null | undefined;
  children?: ReactNode;
}

/** The schema each extension was first drawn with, so every document drawn with it shares one. */
const schemas = new WeakMap<Extension, Schema>();

function schemaFor(extension: Extension): Schema {
  let schema = schemas.get(extension);
  if (!schema) schemas.set(extension, (schema = resolve(extension).schema));
  return schema;
}

const noPlugins = () => () => {};

/** Text that is read, not edited, can be translated by the browser, unlike an editor's. */
const TRANSLATABLE = { translate: "yes" };

/**
 * `state` holding `doc`, by one transaction replacing the range where they differ: blocks before and
 * after it keep their keys, so React keeps their elements. It is applied as an edit from elsewhere,
 * which a plugin that writes in reply skips, and kept out of history.
 */
function replaced(state: EditorState, doc: Node): EditorState {
  const start = state.doc.content.findDiffStart(doc.content);
  if (start === null) return state;
  const end = state.doc.content.findDiffEnd(doc.content);
  let endA = end?.a ?? state.doc.content.size;
  let endB = end?.b ?? doc.content.size;
  // The common end can overlap the common start where the same text repeats.
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }
  const tr = addEffects(state.tr, remote.of(true)).setMeta("addToHistory", false);
  tr.replace(start, endA, doc.slice(start, endB));
  if (!tr.doc.eq(doc)) tr.replaceWith(0, tr.doc.content.size, doc.content);
  return state.apply(tr);
}

/**
 * A document drawn, not edited: the same node views and styles as an editor of it (mentions, code
 * blocks with Copy, math), with no `EditorView`. react-prosemirror draws it in its static mode, so
 * it renders on a server and costs a React tree, not a view with its observers, per document: one
 * per message in a list of hundreds. Put `Editor.Content` inside for the text; the parts and node
 * views read it as they would an editor in the `"view"` mode (`useEditable()` false), with
 * `useEditorView()` null. Its text
 * can be selected and copied as any page's.
 *
 * ```tsx
 * <Editor.Static extension={extension} content={doc}>
 *   <Editor.Content />
 * </Editor.Static>
 * ```
 */
export function Static({ extension: given, schema: givenSchema, content, decorations, children }: StaticProps) {
  const [extension] = useState(() => given);
  const [schema] = useState(() => givenSchema ?? schemaFor(given));
  // react-prosemirror keys its node views with this plugin: a block keeps its key, and its element, across documents.
  const [keys] = useState(() => reactKeys());
  const [drawn, setDrawn] = useState(() => {
    const made = createState(extension, { schema, content });
    return { content, state: made.reconfigure({ plugins: [...made.plugins, keys] }) };
  });
  let { state } = drawn;
  if (drawn.content !== content) {
    // A new document, drawn in this render rather than after it.
    state = replaced(state, parseContent(schema, content));
    setDrawn({ content, state });
  }
  // A store for each document, rather than one set while rendering: the node views drawn for a new
  // document read it, and documents change seldom.
  const store = useMemo(() => createEditorStore(state), [state]);
  const resolved = useMemo(() => resolve(extension, schema), [extension, schema]);
  // Nothing edits it: `useEditable()` is false and `useMode()` is `"view"` for the parts and node views.
  const context = useMemo(() => ({ store, view: null, addExtension: noPlugins, reconfigure: noPlugins, drawnOnly: true }), [store]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror
        static
        state={state}
        attributes={TRANSLATABLE}
        decorations={decorations}
        nodeViewComponents={resolved.components.nodes}
        markViewComponents={resolved.components.marks}
      >
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
