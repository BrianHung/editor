import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { expect, test } from "vitest";

const b = tagged(basicSetup());

// Monaco (vscode.dev, github.dev, StackBlitz…) in a browser can put only text/html and text/plain on
// the clipboard, not `vscode-editor-data`: its HTML is a monospace `white-space: pre` <div> of <div>
// lines. `monospaceCode` reads only <p> lines as a code block, and wraps the whole <div> in <code>.
const MONACO = `<meta charset='utf-8'><div style="color: #cccccc;background-color: #1f1f1f;font-family: Menlo, Monaco, 'Courier New', monospace;font-weight: normal;font-size: 12px;line-height: 18px;white-space: pre;"><div><span style="color: #569cd6;">const</span><span style="color: #cccccc;"> a = 1;</span></div><div><span style="color: #cccccc;">    go();</span></div></div>`;

test("code copied from Monaco in a browser pastes as a code block", () => {
  const ed = setup(basicSetup(), b.doc(b.p()));
  ed.select(1);
  const data: Record<string, string> = { "text/html": MONACO, "text/plain": "const a = 1;\n    go();" };
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { types: Object.keys(data), files: [], items: [], getData: (type: string) => data[type] ?? "" },
  });
  ed.view.dom.dispatchEvent(event);
  expect(ed.view.state.doc.firstChild?.type.name).toBe("code_block");
  expect(ed.view.state.doc.firstChild?.textContent).toBe("const a = 1;\n    go();");
  ed.destroy();
});
