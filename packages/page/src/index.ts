import { defineNodeAttr, definePlugin, type Extension, union } from "@editor-components/core";
import { type Command, type EditorState, Plugin } from "prosemirror-state";

/**
 * A page's own settings, kept as the `doc` node's attributes, so they travel with the document's
 * JSON and undo like any edit.
 */
export interface PageAttrs {
  /** The text column takes the page's whole width, less its gutters. */
  fullWidth: boolean;
}

/** Each setting's value on a new page. */
export const PAGE_ATTRS: Readonly<PageAttrs> = { fullWidth: false };

const NAMES = Object.keys(PAGE_ATTRS) as (keyof PageAttrs)[];

/** The page's settings in `state`, with the defaults for any the document doesn't have. */
export const pageAttrs = (state: EditorState): PageAttrs => {
  const attrs = state.doc.attrs;
  return Object.fromEntries(NAMES.map((name) => [name, name in attrs ? attrs[name] : PAGE_ATTRS[name]])) as unknown as PageAttrs;
};

/**
 * Change some of the page's settings, in one undoable step: `setPageAttrs({ fullWidth: true })`.
 * Fails, changing nothing, when the editor has no `definePageAttrs()` or nothing would change.
 */
export const setPageAttrs =
  (attrs: Partial<PageAttrs>): Command =>
  (state, dispatch) => {
    if (!NAMES.every((name) => name in state.doc.attrs)) return false;
    const changed = (Object.entries(attrs) as [keyof PageAttrs, unknown][]).filter(
      ([name, value]) => NAMES.includes(name) && value !== undefined && state.doc.attrs[name] !== value,
    );
    if (!changed.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const [name, value] of changed) tr.setDocAttribute(name, value);
      dispatch(tr);
    }
    return true;
  };

/** The editor's element says it is a page (`data-page`), and how its settings lay it out. */
const pageDOMAttrs = (state: EditorState): Record<string, string> => {
  const { fullWidth } = pageAttrs(state);
  return { "data-page": "", ...(fullWidth ? { "data-full-width": "" } : {}) };
};

/**
 * Makes the editor a page: its element gets `data-page`, which lays its blocks out on the page's
 * grid (a text column with room either side, so a block can sit wider than the text), and the `doc`
 * node gets the page's settings, `PageAttrs`, set with `setPageAttrs`. With `fullWidth` the element
 * gets `data-full-width` and the text column widens to the page.
 */
export function definePageAttrs(): Extension<never, never> {
  return union(
    defineNodeAttr({ type: "doc", attr: "fullWidth", default: PAGE_ATTRS.fullWidth, validate: "boolean" }),
    definePlugin(new Plugin({ props: { attributes: pageDOMAttrs } })),
  ) as Extension<never, never>;
}
