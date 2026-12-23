// @vitest-environment jsdom
import { type Content, createState, type Extension, nodeSpecs, Prec, union } from "@editor-components/core";
import { fileDropHandler, filePasteHandler } from "../src/files";
import { formatFileSize } from "../src/text";
import { Slice } from "prosemirror-model";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";

const doc = () => nodeSpecs.of({ doc: { content: "block+" } });
const text = () => nodeSpecs.of({ text: { group: "inline" } });
const paragraph = () => nodeSpecs.of({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } });
const heading = () =>
  nodeSpecs.of({
    heading: {
      attrs: { level: { default: 1 } },
      content: "inline*",
      group: "block",
      parseDOM: [1, 2, 3].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
  });
const basics = () => union(doc(), text(), paragraph(), heading());

/** A plain ProseMirror view of the extension's state. */
const mount = (extension: Extension, content?: Content) => new EditorView(document.createElement("div"), { state: createState(extension, { content }) });

describe("file handlers", () => {
  const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
  const paste = (view: EditorView, files: File[]) =>
    view.someProp("handlePaste", (f) => f(view, { clipboardData: { files, getData: () => "" } } as unknown as ClipboardEvent, Slice.empty, false));

  test("pasted files go to handlers by priority", () => {
    const seen: string[] = [];
    const view = mount(
      union(
        basics(),
        filePasteHandler.of(({ files }) => (seen.push(`default ${files[0]!.name}`), true)),
        Prec.high(filePasteHandler.of(() => (seen.push("high"), false))),
      ),
      "<p>hi</p>",
    );
    expect(paste(view, [pdf])).toBe(true);
    expect(seen).toEqual(["high", "default a.pdf"]);
    // A paste with no files never reaches them.
    expect(paste(view, [])).toBeFalsy();
    expect(seen).toHaveLength(2);
    view.destroy();
  });

  test("dropped outside files go to drop handlers with position", () => {
    // files dropped from outside go to the drop handlers, with where they fell; a move inside the editor doesn't
    const seen: number[] = [];
    const view = mount(
      union(
        basics(),
        fileDropHandler.of(({ pos }) => (seen.push(pos), true)),
      ),
      "<p>hi</p>",
    );
    view.posAtCoords = () => ({ pos: 2, inside: -1, affinity: 0 });
    const drop = (moved: boolean) =>
      view.someProp("handleDrop", (f) => f(view, { dataTransfer: { files: [pdf] }, clientX: 0, clientY: 0 } as unknown as DragEvent, Slice.empty, moved));
    expect(drop(true)).toBeFalsy();
    expect(drop(false)).toBe(true);
    expect(seen).toEqual([2]);
    view.destroy();
  });
});

test("formatFileSize gives a size as people read it", () => {
  expect([0, 8, 1024, 2560, 25_088, 3 * 1024 ** 2, 1.5 * 1024 ** 3].map(formatFileSize)).toEqual(["0 B", "8 B", "1 KB", "2.5 KB", "25 KB", "3 MB", "1.5 GB"]);
  expect(formatFileSize(null)).toBe("");
  expect(formatFileSize(-1)).toBe("");
});
