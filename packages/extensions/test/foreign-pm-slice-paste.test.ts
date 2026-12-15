import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// clipboard/paste.ts `normalizePastedHTML` reads any `[data-pm-slice]` as "copied from this editor"
// and skips every cleaner. But ProseMirror's own `serializeForClipboard` writes that attribute, so
// HTML from *any* ProseMirror-based app has it: Linear (whose to-dos `todoItems` exists for), and
// Confluence, Tiptap apps and others. Linear's to-dos then paste as plain bullets.

const linear =
  '<ul data-type="todo_list"><li data-type="todo_item" data-done="false"><span></span><div><p>t1</p></div></li><li data-type="todo_item" data-done="true"><span></span><div><p>t2</p></div></li></ul>';

function paste(html: string) {
  const ed = setup(defineBasicExtension(), "<p></p>");
  ed.select(1);
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
  });
  ed.view.dom.dispatchEvent(event);
  const out = ed.doc();
  ed.destroy();
  return out;
}

test("control: Linear's to-dos without the attribute paste as to-dos", () => {
  expect(paste(linear)).toContain('checklist_item("t1"), checklist_item("t2")');
});

test("Linear's to-dos as ProseMirror copies them (with data-pm-slice) paste as to-dos", () => {
  const copied = linear.replace("<ul ", '<ul data-pm-slice="1 1 []" ');
  expect(paste(copied)).toContain('checklist_item("t1"), checklist_item("t2")');
});
