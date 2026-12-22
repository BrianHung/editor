import { parseContent, setMode } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { markdownOf } from "@editor-components/markdown";
import { setup } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { pageExtension, press } from "./fuzz/page";

const ids = (doc: Node) => {
  const found: unknown[] = [];
  doc.descendants((node) => void (node.isBlock && found.push(node.attrs.id)));
  return found;
};

const at = (doc: Node, text: string) => {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isText && node.text?.includes(text)) pos = p + (node.text?.indexOf(text) ?? 0);
  });
  return pos;
};

// Suggest mode on a page with a title threw on every edit, then let no plugin append (two new
// blocks had one id); a nested item left empty turned its parent into a heading in Markdown; and an
// item whose first block is a list lost its kind in HTML.
test("a reviewer's suggestions survive Markdown and HTML", () => {
  // a reviewer suggests edits to a page, and its Markdown and HTML keep what they made
  const editor = setup(pageExtension, '<h1>Plan</h1><p>Ship it</p><ul><li><p>One</p></li></ul><div data-list-kind="toggle"><p>Two</p></div>');
  const { view } = editor;
  editor.run(setMode("suggest"));
  const end = at(view.state.doc, "Ship it") + "Ship it".length;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
  press(view, "Enter");
  editor.type("Soon");
  press(view, "Enter");
  editor.type("Later");
  const blocks = ids(view.state.doc);
  expect(blocks.every((id) => typeof id === "string")).toBe(true);
  expect(new Set(blocks).size).toBe(blocks.length);

  editor.run(setMode("edit"));
  const one = at(view.state.doc, "One") + "One".length;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, one)));
  press(view, "Enter");
  press(view, "Tab");
  const two = at(view.state.doc, "Two");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, two)));
  press(view, "Backspace");

  const markdown = markdownOf(view.state);
  const written = markdown.serialize(view.state.doc);
  expect(markdown.parse(written).toString()).not.toContain("heading");
  expect(markdown.serialize(markdown.parse(written))).toBe(written);
  const html = htmlOf(view.state.doc);
  expect(parseContent(view.state.schema, html).toJSON()).toEqual(view.state.doc.toJSON());
});

// A paste that starts with a heading, list or quote is closed into blocks of its own, and a list cut
// at the end of its first item, or a toggle heading cut below its heading, was closed as it was cut:
// the page went invalid and the paste threw.
test("a copy from a list through a toggle pastes in a title", () => {
  // a person copies from the end of a list item through a toggle heading and pastes it into the title
  const editor = setup(
    pageExtension,
    '<h1>Plan</h1><ol><li><p>First</p></li><li><p>Second</p></li></ol><div data-node="toggle_heading"><h3>Toggle</h3><p>Under it</p></div><p>Last</p>',
  );
  const { view } = editor;
  const { doc } = view.state;
  // From past the first item's line, and from the middle of the toggle heading's body.
  const slices = [doc.slice(at(doc, "First") + "First".length + 1, at(doc, "Under") + 2), doc.slice(at(doc, "Under") + 2, doc.content.size - 1)];
  for (const slice of slices) {
    const { dom, text } = view.serializeForClipboard(slice);
    const html = dom.innerHTML;
    const clipboardData = { getData: (type: string) => (type === "text/html" ? html : type === "text/plain" ? text : "") };
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    view.pasteHTML(html, Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent);
    view.state.doc.check();
  }
  expect(view.state.doc.firstChild?.type.name).toBe("title");
});
