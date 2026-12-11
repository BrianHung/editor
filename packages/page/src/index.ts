import { defineNodeAttr, definePlugin, union } from "@editor-components/core";
import { type Command, type EditorState, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

export { definePageTitle, type PageTitleOptions, pageTitleOf } from "./title";

/** The typeface a page's text is set in. */
export type PageFont = "default" | "serif" | "mono";

/** Every `PageFont`, in the order a menu offers them. */
export const PAGE_FONTS: readonly PageFont[] = ["default", "serif", "mono"];

/**
 * A page's own settings, kept as the `doc` node's attributes, so they travel with the document's
 * JSON, merge as one value each in collaboration, and undo like any edit.
 */
export interface PageAttrs {
  /** The text column takes the page's whole width, less its gutters. */
  fullWidth: boolean;
  /** The cover image's URL, across the top of the page; `null` for none. */
  cover: string | null;
  /** Which part of a cover taller than its band shows: 0 is its top, 100 its bottom. */
  coverPosition: number;
  /** The page's icon: an emoji, or an image's URL; `null` for none. */
  icon: string | null;
  /** The typeface of the page's text and title. */
  font: PageFont;
  /** The text is set a size smaller. */
  smallText: boolean;
}

/** Each setting's value on a new page. */
export const DEFAULT_PAGE_ATTRS: Readonly<PageAttrs> = { fullWidth: false, cover: null, coverPosition: 50, icon: null, font: "default", smallText: false };

/** The settings' names, in `DEFAULT_PAGE_ATTRS`'s order. */
export const PAGE_ATTR_NAMES: readonly (keyof PageAttrs)[] = ["fullWidth", "cover", "coverPosition", "icon", "font", "smallText"];

const VALIDATE: Record<keyof PageAttrs, string | ((value: unknown) => void)> = {
  fullWidth: "boolean",
  cover: "string|null",
  coverPosition: (value) => {
    if (typeof value !== "number" || !(value >= 0 && value <= 100)) throw new RangeError(`coverPosition must be from 0 to 100, not ${String(value)}`);
  },
  icon: "string|null",
  font: (value) => {
    if (!PAGE_FONTS.some((font) => font === value)) throw new RangeError(`font must be one of ${PAGE_FONTS.join(", ")}, not ${String(value)}`);
  },
  smallText: "boolean",
};

/** Whether a page's icon is an image's URL rather than an emoji. */
export const isImageIcon = (icon: string): boolean => /^(https?:|data:image\/|blob:|\/)/.test(icon);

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
 * Change some of the page's settings, in one undoable step: `setPageAttrs({ fullWidth: true })`.
 * Fails, changing nothing, when the editor has no `definePageAttrs()` or nothing would change.
 */
export const setPageAttrs =
  (attrs: Partial<PageAttrs>): Command =>
  (state, dispatch) => {
    if (!PAGE_ATTR_NAMES.every((name) => name in state.doc.attrs)) return false;
    const changed = PAGE_ATTR_NAMES.filter((name) => attrs[name] !== undefined && state.doc.attrs[name] !== attrs[name]);
    if (!changed.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const name of changed) tr.setDocAttribute(name, attrs[name]);
      dispatch(tr);
    }
    return true;
  };

/** The editor's element says it is a page (`data-page`), and how its settings lay it out. */
const pageDOMAttrs = (state: EditorState): Record<string, string> => {
  const { fullWidth, font, smallText } = pageAttrsOf(state);
  return {
    "data-page": "",
    ...(fullWidth ? { "data-full-width": "" } : {}),
    ...(font !== "default" ? { "data-font": font } : {}),
    ...(smallText ? { "data-small-text": "" } : {}),
  };
};

/**
 * How far from the scroller's edges a page keeps the caret as it moves, in pixels: ProseMirror's
 * `scrollMargin`, and its `scrollThreshold` too, so the page scrolls before the caret reaches an
 * edge. A block added at the bottom comes in with room under it, as in Notion, not at the edge.
 */
const SCROLL_MARGIN = { top: 40, bottom: 120, left: 5, right: 5 };

/**
 * Makes the editor a page: its element gets `data-page`, which lays its blocks out on the page's
 * grid (a text column with room either side, so a block can sit wider than the text), and the `doc`
 * node gets the page's settings, `PageAttrs`, set with `setPageAttrs`. The element gets
 * `data-full-width`, `data-font` and `data-small-text` for the settings that lay it out. The caret
 * is kept clear of the top and bottom of what scrolls the page.
 */
export function definePageAttrs() {
  return union(
    ...PAGE_ATTR_NAMES.map((attr) => defineNodeAttr({ type: "doc", attr, default: DEFAULT_PAGE_ATTRS[attr], validate: VALIDATE[attr] })),
    definePlugin(new Plugin({ props: { attributes: pageDOMAttrs, scrollMargin: SCROLL_MARGIN, scrollThreshold: SCROLL_MARGIN } })),
    definePlugin(pressKeepsPageStill()),
  );
}

/** The views where a mouse button is down and the pointer hasn't moved since, and where it went down. */
const pressed = new WeakMap<EditorView, { x: number; y: number }>();

/**
 * A press holds the page still until the pointer drags. ProseMirror sets the selection as the button
 * goes down and scrolls it into view, so with the page's margins a click on a line near the bottom
 * would scroll the page under the pointer, and the release would land on another block. Dragging
 * scrolls as before, so a selection dragged past an edge still brings the page with it.
 */
const pressKeepsPageStill = () =>
  new Plugin({
    view(view) {
      const win = view.dom.ownerDocument.defaultView;
      const down = (e: MouseEvent) => {
        if (e.button === 0 && e.target instanceof Node && view.dom.contains(e.target)) pressed.set(view, { x: e.clientX, y: e.clientY });
      };
      // ProseMirror's own distance for a press that moved.
      const move = (e: MouseEvent) => {
        const at = pressed.get(view);
        if (at && Math.max(Math.abs(e.clientX - at.x), Math.abs(e.clientY - at.y)) > 8) pressed.delete(view);
      };
      const up = () => pressed.delete(view);
      const listeners: [string, (e: MouseEvent) => void][] = [
        ["mousedown", down],
        ["mousemove", move],
        ["mouseup", up],
      ];
      for (const [type, listener] of listeners) win?.addEventListener(type, listener as EventListener, true);
      return {
        destroy() {
          for (const [type, listener] of listeners) win?.removeEventListener(type, listener as EventListener, true);
          pressed.delete(view);
        },
      };
    },
    props: { handleScrollToSelection: (view) => pressed.has(view) },
  });
