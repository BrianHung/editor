import {
  contentAttributes,
  nodeAttr,
  plugin,
  Prec,
  scrollerOf,
  ViewPlugin,
  type Command,
  editorError,
  isDOMNode,
  type Extension,
  type Reader,
} from "@editor-components/core";
import { type EditorState, Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { markdownRule } from "@editor-components/markdown/rules";

// The page's settings and their defaults.

/** The typeface a page's text is set in. */
export type PageFont = "default" | "serif" | "mono";

const pageFonts: readonly PageFont[] = ["default", "serif", "mono"];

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

/** Whether `value` is one the setting `name` can take. */
export function isPageAttr(name: keyof PageAttrs, value: unknown): boolean {
  switch (name) {
    case "fullWidth":
    case "smallText":
      return typeof value === "boolean";
    case "cover":
    case "icon":
      return value === null || typeof value === "string";
    case "coverPosition":
      return typeof value === "number" && value >= 0 && value <= 100;
    case "font":
      return pageFonts.some((font) => font === value);
  }
}

/**
 * The page's settings in `state`, with the defaults for any the document doesn't have. A reader
 * whose value is the same while every setting is, so `useEditorState(pageAttrsOf)` re-renders a
 * settings menu only when one changes.
 */
export const pageAttrsOf: Reader<PageAttrs> = Object.assign(
  (state: EditorState): PageAttrs => {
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
  },
  {
    equal: (a: PageAttrs, b: PageAttrs) =>
      a.fullWidth === b.fullWidth &&
      a.cover === b.cover &&
      a.coverPosition === b.coverPosition &&
      a.icon === b.icon &&
      a.font === b.font &&
      a.smallText === b.smallText,
  },
);

/**
 * Change some of the page's settings, in one undoable step: `pageAttrs.set({ fullWidth: true })`.
 * Fails, changing nothing, when the editor has no `pageAttrs()`, nothing would change, or a
 * value is one the page can't take.
 */
const setPageAttrs =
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
 * edge. A block added at the bottom comes in with room under it, not at the edge.
 */
const SCROLL_MARGIN = { top: 40, bottom: 120, left: 5, right: 5 };

/**
 * Keep the caret `SCROLL_MARGIN` clear of the edges of the page's nearest scroller, scrolling only
 * that: ProseMirror's own scrolls every scrolling element around the editor, so a page embedded in a
 * scrolling document moved the document too. With no scroller of its own that overflows, the window
 * is the page's, and ProseMirror's scrolls it.
 */
function scrollWithin(view: EditorView): boolean {
  // Unfocused (a menu has the focus), ProseMirror scrolls nothing, and neither does this.
  const scroller = view.hasFocus() ? scrollerOf(view.dom, { overflowing: true }) : null;
  if (!scroller) return false;
  const caret = view.coordsAtPos(view.state.selection.head);
  const top = scroller.getBoundingClientRect().top + scroller.clientTop;
  const bottom = top + scroller.clientHeight;
  if (caret.top < top + SCROLL_MARGIN.top) scroller.scrollTop -= top + SCROLL_MARGIN.top - caret.top;
  else if (caret.bottom > bottom - SCROLL_MARGIN.bottom) scroller.scrollTop += caret.bottom - (bottom - SCROLL_MARGIN.bottom);
  return true;
}

/**
 * Makes the editor a page: its element gets `data-page`, which lays its blocks out on the page's
 * grid (a text column with room either side, so a block can sit wider than the text), and the `doc`
 * node gets the page's settings, `PageAttrs`, set with `pageAttrs.set`. The element gets
 * `data-full-width`, `data-font` and `data-small-text` for the settings that lay it out. The caret
 * is kept clear of the top and bottom of what scrolls the page.
 */
export function pageAttrs(): Extension {
  return [
    ...PAGE_ATTR_NAMES.map((attr) =>
      nodeAttr.of({
        type: "doc",
        attr,
        default: DEFAULT_PAGE_ATTRS[attr],
        validate: (value) => {
          if (!isPageAttr(attr, value)) throw editorError("page/invalid-attr", `A page's ${attr} can't be ${String(value)}`, { kind: RangeError });
        },
      }),
    ),
    contentAttributes.of(pageDOMAttrs),
    // Lowest, in ProseMirror's own place: every other feature's handleScrollToSelection (a press held, find) is asked first.
    Prec.lowest(plugin.of(new Plugin({ props: { handleScrollToSelection: scrollWithin, scrollMargin: SCROLL_MARGIN, scrollThreshold: SCROLL_MARGIN } }))),
    plugin.of(pressKeepsPageStill),
    pageAttrs.markdown,
  ];
}

/** Where the mouse button went down in an editor, while the pointer hasn't moved since. */
class Press implements PluginView {
  at: { x: number; y: number } | null = null;
  private readonly win: Window | null;

  constructor(private readonly view: EditorView) {
    this.win = view.dom.ownerDocument.defaultView;
    this.win?.addEventListener("mousedown", this.down, true);
    this.win?.addEventListener("mousemove", this.move, true);
    this.win?.addEventListener("mouseup", this.up, true);
  }

  private readonly down = (e: MouseEvent) => {
    if (e.button === 0 && isDOMNode(e.target) && this.view.dom.contains(e.target)) this.at = { x: e.clientX, y: e.clientY };
  };

  // More than 4 pixels either way is a drag, as prosemirror-view's `MouseDown` counts it.
  private readonly move = (e: MouseEvent) => {
    if (this.at && Math.max(Math.abs(e.clientX - this.at.x), Math.abs(e.clientY - this.at.y)) > 4) this.at = null;
  };

  private readonly up = () => {
    this.at = null;
  };

  destroy() {
    this.win?.removeEventListener("mousedown", this.down, true);
    this.win?.removeEventListener("mousemove", this.move, true);
    this.win?.removeEventListener("mouseup", this.up, true);
  }
}

const presses = ViewPlugin.define((view) => new Press(view), { name: "pagePresses" });

/**
 * A press holds the page still until the pointer drags. prosemirror-view, since 1.43, sets the
 * selection as the button goes down and scrolls it into view, so with the page's margins a click on
 * a line near the bottom would scroll the page under the pointer, and the release would land on
 * another block. Dragging scrolls as before, so a selection dragged past an edge brings the page.
 */
const pressKeepsPageStill = new Plugin({
  view: presses.view,
  props: { handleScrollToSelection: (view) => !!presses.get(view)?.at },
});

/** The page's settings as front matter: each that isn't its default (`icon`, `cover`, `fullWidth`…), as JSON values. */
pageAttrs.markdown = markdownRule.of({
  frontMatter: {
    write: (doc) =>
      Object.fromEntries(
        PAGE_ATTR_NAMES.filter((name) => name in doc.attrs && doc.attrs[name] !== DEFAULT_PAGE_ATTRS[name]).map((name) => [name, doc.attrs[name]]),
      ),
    read: (doc, data) => {
      let attrs = doc.attrs;
      // A value the page can't take is left at its default.
      for (const name of PAGE_ATTR_NAMES) if (name in data && name in doc.attrs && isPageAttr(name, data[name])) attrs = { ...attrs, [name]: data[name] };
      return attrs === doc.attrs ? doc : doc.type.create(attrs, doc.content, doc.marks);
    },
  },
});

/** Every `PageFont`, in the order a menu offers them. */
pageAttrs.fonts = pageFonts;

/**
 * Change some of the page's settings, in one undoable step: `pageAttrs.set({ fullWidth: true })`.
 * Fails, changing nothing, when the editor has no `pageAttrs()`, nothing would change, or a
 * value is one the page can't take.
 */
pageAttrs.set = setPageAttrs;
