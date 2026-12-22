import type { Command } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { DEFAULT_PAGE_ATTRS, isPageAttr, PAGE_ATTR_NAMES, type PageAttrs } from "./attrs";

/** The page's settings in `state`, with the defaults for any the document doesn't have. */
export const pageAttrsOf = (state: EditorState): PageAttrs => {
  const attrs = state.doc.attrs;
  const read = <K extends keyof PageAttrs>(name: K): PageAttrs[K] => (name in attrs ? attrs[name] : DEFAULT_PAGE_ATTRS[name]);
  return {
    fullWidth: read("fullWidth"),
    cover: read("cover"),
    coverPosition: read("coverPosition"),
    icon: read("icon"),
    font: read("font"),
    smallText: read("smallText"),
  };
};

/**
 * Change some of the page's settings, in one undoable step: `pageAttrs.set({ fullWidth: true })`.
 * Fails, changing nothing, when the editor has no `pageAttrs()`, nothing would change, or a
 * value is one the page can't take.
 */
export const setPageAttrs =
  (attrs: Partial<PageAttrs>): Command =>
  (state, dispatch) => {
    if (!PAGE_ATTR_NAMES.every((name) => name in state.doc.attrs)) return false;
    const changed = PAGE_ATTR_NAMES.filter((name) => attrs[name] !== undefined && state.doc.attrs[name] !== attrs[name]);
    if (!changed.length || !changed.every((name) => isPageAttr(name, attrs[name]))) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const name of changed) tr.setDocAttribute(name, attrs[name]);
      dispatch(tr);
    }
    return true;
  };

/** The page's title as text, or null when the page has no title node (no `pageTitle`). */
export const pageTitleOf = (state: EditorState): string | null => {
  const first = state.doc.firstChild;
  return first?.type.name === "title" ? first.textContent : null;
};
