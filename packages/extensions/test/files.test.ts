// @vitest-environment jsdom
import { type Content, createState, defineNodes, type Extension, Priority, union, withPriority } from "@editor-components/core";
import { defineFileDropHandler, defineFilePasteHandler, formatFileSize } from "@editor-components/extensions/files";
import { Slice } from "prosemirror-model";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";

const doc = () => defineNodes({ doc: { content: "block+" } });
const text = () => defineNodes({ text: { group: "inline" } });
const paragraph = () => defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } });
const heading = () =>
  defineNodes({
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
    view.someProp("handlePaste", (f) => f(view, { clipboardData: { files, getData: () => "" } } as unknown as ClipboardEvent, Slice.empty));

  test("files pasted go to the handlers, highest priority first, until one takes them", () => {
    const seen: string[] = [];
    const view = mount(
      union(
        basics(),
        defineFilePasteHandler(({ files }) => (seen.push(`default ${files[0]!.name}`), true)),
        withPriority(
          defineFilePasteHandler(() => (seen.push("high"), false)),
          Priority.high,
        ),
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

  test("files dropped from outside go to the drop handlers, with where they fell; a move inside the editor doesn't", () => {
    const seen: number[] = [];
    const view = mount(
      union(
        basics(),
        defineFileDropHandler(({ pos }) => (seen.push(pos), true)),
      ),
      "<p>hi</p>",
    );
    view.posAtCoords = () => ({ pos: 2, inside: -1, affinity: 0 });
    let prevented = false;
    const drop = (moved: boolean) =>
      view.someProp("handleDrop", (f) =>
        f(
          view,
          { dataTransfer: { files: [pdf] }, clientX: 0, clientY: 0, preventDefault: () => (prevented = true) } as unknown as DragEvent,
          Slice.empty,
          moved,
        ),
      );
    expect(drop(true)).toBeFalsy();
    expect(drop(false)).toBe(true);
    expect(seen).toEqual([2]);
    expect(prevented).toBe(true);
    view.destroy();
  });
});

test("formatFileSize gives a size as people read it", () => {
  expect([0, 8, 1024, 2560, 25_088, 3 * 1024 ** 2, 1.5 * 1024 ** 3].map(formatFileSize)).toEqual(["0 B", "8 B", "1 KB", "2.5 KB", "25 KB", "3 MB", "1.5 GB"]);
  expect(formatFileSize(null)).toBe("");
  expect(formatFileSize(-1)).toBe("");
});
