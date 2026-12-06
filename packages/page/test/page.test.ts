// @vitest-environment jsdom
import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { undo } from "prosemirror-history";
import type { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { definePageAttrs, pageAttrs, setPageAttrs } from "../src";

const extension = union(defineBasicExtension(), definePageAttrs());

test("full width is the doc's attribute: set in one undoable step, kept in JSON, and written on the editor's element", () => {
  let state: EditorState = createState(extension, { content: "<p>One</p>" });
  expect(pageAttrs(state)).toEqual({ fullWidth: false });
  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction: (tr) => view.updateState((state = view.state.apply(tr))) });
  expect(view.dom.hasAttribute("data-page")).toBe(true);
  expect(view.dom.hasAttribute("data-full-width")).toBe(false);

  expect(setPageAttrs({ fullWidth: true })(view.state, view.dispatch)).toBe(true);
  expect(pageAttrs(state).fullWidth).toBe(true);
  expect(state.doc.toJSON().attrs).toEqual({ fullWidth: true });
  expect(view.dom.hasAttribute("data-full-width")).toBe(true);
  // Nothing to change: the command fails.
  expect(setPageAttrs({ fullWidth: true })(state)).toBe(false);

  undo(view.state, view.dispatch);
  expect(pageAttrs(state).fullWidth).toBe(false);
  expect(view.dom.hasAttribute("data-full-width")).toBe(false);
  view.destroy();
});

test("without definePageAttrs the command fails and the settings are the defaults", () => {
  const state = createState(defineBasicExtension(), { content: "<p>One</p>" });
  expect(setPageAttrs({ fullWidth: true })(state)).toBe(false);
  expect(pageAttrs(state)).toEqual({ fullWidth: false });
});
