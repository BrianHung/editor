import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { table } from "@editor-components/table";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { normalizePastedHTML } from "../src/clipboard/paste";

// `monospaceCode`'s last pass wraps every element styled in a monospace font in `<code>`, a cell
// too: `<tr><code><td>` is not a table the HTML parser keeps (it fosters the `<code>` out of the
// table), so the cell's words lose the inline code a monospace span in it would have had.

test("a monospace table cell isn't wrapped in <code> outside it", () => {
  const out = normalizePastedHTML(`<table><tr><td style="font-family:Courier New">x</td><td>y</td></tr></table>`, document);
  expect(out).not.toMatch(/<code><td/);
});

test("a monospace table cell pastes as inline code", () => {
  // a table cell set in a monospace font pastes as inline code, as a monospace span does
  const extension = union(basicSetup(), table());
  const { doc, p } = tagged(extension);
  const ed = setup(extension, doc(p("<a>")));
  const html = `<table><tr><td style="font-family:Courier New">x</td><td>y</td></tr></table>`;
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
  });
  ed.view.dom.dispatchEvent(event);
  expect(ed.doc()).toContain('code("x")');
  ed.destroy();
});
