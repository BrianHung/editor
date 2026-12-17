import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// Content moves between the flat and nested list schemas as HTML: a flat toggle copied as a list is
// read by the nested schema as a toggle list, as a nested one is by the flat schema.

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
  const from = setup(basicSetup(), `<ul data-node="toggle_list"><li><p>t</p><p>body</p></li></ul>`);
  const into = setup(flatListSetup(), "<p></p>");
  into.select(1);
  paste(into.view, copyAll(from));
  expect(into.doc()).toBe('doc(list(paragraph("t"), paragraph("body")))');
  expect(into.view.state.doc.firstChild?.attrs.kind).toBe("toggle");
  from.destroy();
  into.destroy();
});

test("a flat toggle copied into a nested-list editor is a toggle list", () => {
  const from = setup(flatListSetup(), `<ul><li data-list-kind="toggle"><p>t</p><p>body</p></li></ul>`);
  const into = setup(basicSetup(), "<p></p>");
  into.select(1);
  paste(into.view, copyAll(from));
  expect(into.doc()).toBe('doc(toggle_list(list_item(paragraph("t"), paragraph("body"))))');
  from.destroy();
  into.destroy();
});
