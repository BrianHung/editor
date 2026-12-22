import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { undo } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { blockActions } from "@editor-components/extensions/block-actions";
import { TextSelection } from "prosemirror-state";
import { pageAttrs, pageTitle, pageAttrsOf, pageTitleOf } from "../src";
import { DEFAULT_PAGE_ATTRS } from "#internal";

const extension = union(basicSetup(), pageAttrs());

test("full width is an undoable doc attribute", () => {
  // full width is the doc's attribute: set in one undoable step, kept in JSON, and written on the editor's element
  let state: EditorState = stateOf(extension, ({ doc, p }) => doc(p("One")));
  expect(pageAttrsOf(state)).toEqual(DEFAULT_PAGE_ATTRS);
  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction: (tr) => view.updateState((state = view.state.apply(tr))) });
  expect(view.dom.hasAttribute("data-page")).toBe(true);
  expect(view.dom.hasAttribute("data-full-width")).toBe(false);

  expect(pageAttrs.set({ fullWidth: true })(view.state, view.dispatch)).toBe(true);
  expect(pageAttrsOf(state).fullWidth).toBe(true);
  expect(state.doc.toJSON().attrs).toEqual({ ...DEFAULT_PAGE_ATTRS, fullWidth: true });
  expect(view.dom.hasAttribute("data-full-width")).toBe(true);
  // Nothing to change: the command fails.
  expect(pageAttrs.set({ fullWidth: true })(state)).toBe(false);

  undo(view.state, view.dispatch);
  expect(pageAttrsOf(state).fullWidth).toBe(false);
  expect(view.dom.hasAttribute("data-full-width")).toBe(false);
  view.destroy();

  // Without pageAttrs the command fails and the settings are the defaults.
  const plain = stateOf(basicSetup(), ({ doc, p }) => doc(p("One")));
  expect(pageAttrs.set({ fullWidth: true })(plain)).toBe(false);
  expect(pageAttrsOf(plain)).toEqual(DEFAULT_PAGE_ATTRS);
});

test("cover, icon, typeface and size change in one step", () => {
  // cover, icon, typeface and small text change together in one step, and the element says how the text is set
  let state: EditorState = stateOf(extension, ({ doc, p }) => doc(p("One")));
  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction: (tr) => view.updateState((state = view.state.apply(tr))) });
  pageAttrs.set({ cover: "/cover.jpg", coverPosition: 20, icon: "🌱", font: "serif", smallText: true })(view.state, view.dispatch);
  expect(pageAttrsOf(state)).toMatchObject({ cover: "/cover.jpg", coverPosition: 20, icon: "🌱", font: "serif", smallText: true });
  expect(view.dom.getAttribute("data-font")).toBe("serif");
  expect(view.dom.hasAttribute("data-small-text")).toBe(true);
  // A value the setting can't take doesn't load.
  expect(() => state.schema.nodeFromJSON({ type: "doc", attrs: { font: "comic" }, content: [{ type: "paragraph" }] })).toThrow();
  undo(view.state, view.dispatch);
  expect(pageAttrsOf(state)).toEqual(DEFAULT_PAGE_ATTRS);
  expect(view.dom.hasAttribute("data-font")).toBe(false);
  view.destroy();
});

test("every page has a title first, and blocks stay below", () => {
  // a title is the page's first node: every page has one, and blocks don't move above it
  const titled = union(basicSetup(), pageAttrs(), pageTitle());
  const state = createState(titled);
  expect(state.doc.toJSON().content).toEqual([{ type: "title" }, { type: "paragraph" }]);
  const parsed = createState(titled, { content: "<h1 data-node='title'>Notes</h1><p>One</p>" });
  expect(parsed.doc.firstChild?.textContent).toBe("Notes");
  expect(pageTitleOf(parsed)).toBe("Notes");
  expect(pageTitleOf(createState(basicSetup()))).toBe(null);
  const inFirst = parsed.apply(parsed.tr.setSelection(TextSelection.create(parsed.doc, parsed.doc.firstChild!.nodeSize + 1)));
  expect(blockActions.moveUp(inFirst)).toBe(false);
});

test("Backspace at the first block never touches the title", () => {
  const titled = union(basicSetup(), pageTitle());
  const view = new EditorView(document.createElement("div"), { state: createState(titled, { content: "<h1 data-node='title'>Title</h1><p>a<br>b</p>" }) });
  const backspace = () => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Backspace" })));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.firstChild!.nodeSize + 1)));
  backspace();
  backspace();
  expect(view.state.doc.firstChild!.textContent).toBe("Title");
  expect(view.state.selection.empty).toBe(true);
  view.destroy();
});
