import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";

// The flat list's to-do rule takes `[X] ` (GitHub writes it too); the to-do block's rule doesn't,
// so the same keystrokes tick a to-do in one list model and leave text in the other.

test("`[X] ` makes a ticked to-do", () => {
  const flatExtension = flatListSetup();
  const f = tagged(flatExtension);
  const flat = setup(flatExtension, f.doc(f.p("<a>")));
  flat.type("[X] ");
  expect(flat.doc()).toBe("doc(list(paragraph))");
  expect(flat.view.state.doc.firstChild?.attrs.checked).toBe(true);
  flat.destroy();

  const extension = basicSetup();
  const b = tagged(extension);
  const ed = setup(extension, b.doc(b.p("<a>")));
  ed.type("[X] ");
  expect(ed.doc()).toBe("doc(checklist_item)");
  expect(ed.view.state.doc.firstChild?.attrs.checked).toBe(true);
  ed.destroy();
});
