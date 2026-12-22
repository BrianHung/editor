import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";

const b = tagged(basicSetup());

// Every ProseMirror app's clipboard HTML has `data-pm-slice`; only this editor's own is marked as
// copied from it, so HTML from other ProseMirror apps (to-dos from an issue tracker) still goes
// through the cleaners.

const linear =
  '<ul data-type="todo_list"><li data-type="todo_item" data-done="false"><span></span><div><p>t1</p></div></li><li data-type="todo_item" data-done="true"><span></span><div><p>t2</p></div></li></ul>';

function paste(html: string) {
  const ed = setup(basicSetup(), b.doc(b.p()));
  ed.select(1);
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
  });
  ed.view.dom.dispatchEvent(event);
  const out = ed.doc();
  ed.destroy();
  return out;
}

test("control: foreign to-dos without the attribute paste", () => {
  expect(paste(linear)).toContain('checklist_item("t1"), checklist_item("t2")');
});

test("foreign to-dos with data-pm-slice paste as to-dos", () => {
  const copied = linear.replace("<ul ", '<ul data-pm-slice="1 1 []" ');
  expect(paste(copied)).toContain('checklist_item("t1"), checklist_item("t2")');
});
