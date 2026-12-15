import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// basic/src/index.ts on `lists`: "content moves between the two as HTML or Markdown". A nested
// toggle list copied into a flat-list editor comes in as toggles (flat-list's parse rule for
// `ul[data-node=toggle_list] > li`), but the other way round a flat toggle, copied as
// `<ul><li data-list-kind="toggle">` (clipboard/copy.ts flatItemsAsLists), is read by the nested
// schema as a plain bullet: no parse rule reads `data-list-kind="toggle"`.

function paste(view: ReturnType<typeof setup>["view"], html: string) {
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
  });
  view.dom.dispatchEvent(event);
}

const copyAll = (ed: ReturnType<typeof setup>) => {
  const { doc } = ed.view.state;
  return ed.view.serializeForClipboard(doc.slice(0, doc.content.size)).dom.innerHTML;
};

test("control: a nested toggle list copied into a flat-list editor is a toggle", () => {
  const from = setup(defineBasicExtension(), `<ul data-node="toggle_list"><li><p>t</p><p>body</p></li></ul>`);
  const into = setup(defineBasicExtension({ lists: "flat" }), "<p></p>");
  into.select(1);
  paste(into.view, copyAll(from));
  expect(into.doc()).toBe('doc(list(paragraph("t"), paragraph("body")))');
  expect(into.view.state.doc.firstChild?.attrs.kind).toBe("toggle");
  from.destroy();
  into.destroy();
});

test("a flat toggle copied into a nested-list editor is a toggle list", () => {
  const from = setup(defineBasicExtension({ lists: "flat" }), `<ul><li data-list-kind="toggle"><p>t</p><p>body</p></li></ul>`);
  const into = setup(defineBasicExtension(), "<p></p>");
  into.select(1);
  paste(into.view, copyAll(from));
  expect(into.doc()).toBe('doc(toggle_list(list_item(paragraph("t"), paragraph("body"))))');
  from.destroy();
  into.destroy();
});
