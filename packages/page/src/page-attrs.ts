import { nodeAttr, plugins, union, ViewPlugin } from "@editor-components/core";
import { editorError, isDOMNode } from "@editor-components/core/internal";
import { type EditorState, Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { DEFAULT_PAGE_ATTRS, isPageAttr, PAGE_ATTR_NAMES, pageFonts } from "./attrs";
import { markdownRules } from "@editor-components/markdown/rules";
import { pageAttrsOf, setPageAttrs } from "./commands";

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
 * Makes the editor a page: its element gets `data-page`, which lays its blocks out on the page's
 * grid (a text column with room either side, so a block can sit wider than the text), and the `doc`
 * node gets the page's settings, `PageAttrs`, set with `pageAttrs.set`. The element gets
 * `data-full-width`, `data-font` and `data-small-text` for the settings that lay it out. The caret
 * is kept clear of the top and bottom of what scrolls the page.
 */
export function pageAttrs() {
  return union(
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
    plugins.of(new Plugin({ props: { attributes: pageDOMAttrs, scrollMargin: SCROLL_MARGIN, scrollThreshold: SCROLL_MARGIN } })),
    plugins.of(pressKeepsPageStill),
    pageAttrs.markdown,
  );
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

const presses = ViewPlugin.define("pagePresses", (view) => new Press(view));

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
pageAttrs.markdown = markdownRules.of({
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
