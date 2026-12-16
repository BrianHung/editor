import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { beforeAll, expect, test } from "vitest";
import { defineImage } from "../src";

beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

// Word, Excel, PowerPoint and Numbers on macOS (and Google Sheets in Chrome) put a PNG picture of
// the copied text on the clipboard beside its HTML, and Chrome lists it in `clipboardData.files`.
// `defineFilePasteHandler` (extensions/files/index.ts:33) hands the files over before the HTML, and
// media's handler (media/src/blocks.ts:41) only steps back for HTML with an `<img>`: the paste
// becomes an uploaded image of the paragraph instead of its text.
test("text copied from an office app, with its picture beside it, pastes as text", () => {
  const ed = setup(union(defineBasicExtension(), defineImage({ upload: async () => ({ src: "https://cdn.example/x.png" }) })), "<p></p>");
  const png = new File(["png"], "image.png", { type: "image/png" });
  const html = '<html><body><p class="MsoNormal"><span lang="EN-US">Quarterly numbers</span></p></body></html>';
  const clipboardData = {
    files: [png],
    types: ["text/html", "text/plain", "Files"],
    getData: (t: string) => (t === "text/html" ? html : t === "text/plain" ? "Quarterly numbers" : ""),
  };
  const taken = ed.view.someProp("handlePaste", (f) => f(ed.view, { clipboardData } as unknown as ClipboardEvent, Slice.empty));
  expect(taken).toBeFalsy();
  ed.destroy();
});
