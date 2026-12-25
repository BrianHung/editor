import { createState, StateEffect, type Extension, mode, parseContent, skipHistory } from "@editor-components/core";
import { resolveExtension, remoteEffect } from "@editor-components/core/binding";

import { ProseMirror, reactKeys } from "@handlewithcare/react-prosemirror";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { DecorationSource } from "prosemirror-view";
import { type ReactNode, useState } from "react";
import { drawsComponents, viewComponentsOf } from "../views";

/** Props for `Editor.Static`. */
export interface StaticProps {
  /**
   * What the document is drawn with: its nodes, marks and React node views, the same extensions an
   * editor of it is made with. Read once. Every `Editor.Static` given the same value shares one
   * schema, so make it once (outside the component, or in `useState`), not in place each render.
   */
  extensions: Extension;
  /** A schema to use rather than one made from the extension (`createState`'s `schema`). Read once. */
  schema?: Schema | undefined;
  /**
   * The document: a ProseMirror node or its JSON. A new value is drawn as the difference from the
   * last, so the blocks that didn't change keep their elements, and their node views their state.
   */
  content: Node | Record<string, unknown>;
  /** ProseMirror's `decorations` prop: decorations to draw, from the state drawn. */
  decorations?: ((state: EditorState) => DecorationSource | null | undefined) | undefined;
  /** The parts inside: `Editor.Content` for the document. */
  children?: ReactNode | undefined;
}

/** The schema each extension was first drawn with, so every document drawn with it shares one. */
const schemas = new WeakMap<Extension, Schema>();

function schemaFor(extension: Extension): Schema {
  let schema = schemas.get(extension);
  if (!schema) schemas.set(extension, (schema = resolveExtension(extension).schema));
  return schema;
}

/** Text that is read, not edited, can be translated by the browser, unlike an editor's. */
const TRANSLATABLE = { translate: "yes" };

/**
 * `state` holding `doc`, by one transaction replacing the range where they differ: blocks before and
 * after it keep their keys, so React keeps their elements. The document's own attributes (a page's
 * settings) are set as they differ. It is applied as an edit from elsewhere, which a plugin that
 * writes in reply skips, and kept out of history.
 */
function replaced(state: EditorState, doc: Node): EditorState {
  const tr = skipHistory(StateEffect.add(state.tr, remoteEffect.of(true)));
  for (const [name, value] of Object.entries(doc.attrs)) if (state.doc.attrs[name] !== value) tr.setDocAttribute(name, value);
  const start = state.doc.content.findDiffStart(doc.content);
  if (start !== null) {
    const end = state.doc.content.findDiffEnd(doc.content);
    let endA = end?.a ?? state.doc.content.size;
    let endB = end?.b ?? doc.content.size;
    // The common end can overlap the common start where the same text repeats.
    const overlap = start - Math.min(endA, endB);
    if (overlap > 0) {
      endA += overlap;
      endB += overlap;
    }
    tr.replace(start, endA, doc.slice(start, endB));
    if (!tr.doc.eq(doc)) tr.replaceWith(0, tr.doc.content.size, doc.content);
  }
  return tr.docChanged ? state.apply(tr) : state;
}

/**
 * A document drawn, not edited, with an editor's node views and styles and no `EditorView`; put
 * `Editor.Content` inside.
 */
export function Static({ extensions: given, schema: givenSchema, content, decorations, children }: StaticProps) {
  const [extension] = useState(() => given);
  const [schema] = useState(() => givenSchema ?? schemaFor(given));
  // react-prosemirror keys its node views with this plugin: a block keeps its key, and its element, across documents.
  const [keys] = useState(() => reactKeys());
  const [drawn, setDrawn] = useState(() => {
    const made = createState([mode({ mode: "view" }), extension, drawsComponents], { schema, content });
    return { content, state: made.reconfigure({ plugins: [...made.plugins, keys] }) };
  });
  let { state } = drawn;
  if (drawn.content !== content) {
    // A new document, drawn in this render rather than after it.
    state = replaced(state, parseContent(schema, content));
    setDrawn({ content, state });
  }
  const views = viewComponentsOf(state);
  // Nothing edits it: drawn `static`, in the `"view"` mode, which the parts and node views read (`mode.isEditable` is false).
  return (
    <ProseMirror
      static
      state={state}
      attributes={TRANSLATABLE}
      {...(decorations && { decorations })}
      nodeViewComponents={views.nodeViewComponents}
      markViewComponents={views.markViewComponents}
    >
      {children}
    </ProseMirror>
  );
}
