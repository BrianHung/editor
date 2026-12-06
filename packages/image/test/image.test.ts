import { getHTML, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { type MediaUpload, mediaUploads } from "@editor-components/media";
import { defineImage, insertImage } from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string, upload?: MediaUpload) => (current = setup(union(defineBasicExtension(), defineImage({ upload })), content));
afterEach(() => current?.destroy());

beforeAll(() => {
  // jsdom has no object URLs; the placeholder only needs a string.
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("figures, lone images and images among words read in, and write out as they came", () => {
  const html =
    '<figure data-align="start"><img src="/a.png" alt="A chart" width="320"><figcaption>Sales <strong>up</strong></figcaption></figure>' +
    '<p><img src="/b.png" alt=""></p>' +
    '<p>An <img src="/c.png" alt="icon"> in a line</p>';
  const { view, doc } = page(html);
  expect(doc()).toBe('doc(image_block("Sales ", strong("up")), image_block, paragraph("An ", image_inline, " in a line"))');
  const [figure, lone, line] = [0, 1, 2].map((i) => view.state.doc.child(i));
  expect(figure!.attrs).toEqual({ src: "/a.png", alt: "A chart", title: null, width: 320, align: "start", layout: null });
  expect(lone!.attrs).toMatchObject({ src: "/b.png", alt: "", align: "center" });
  expect(line!.child(1).attrs).toEqual({ src: "/c.png", alt: "icon", title: null });

  // Out and back in, and through JSON, nothing changes.
  const again = page(getHTML(view.state.doc));
  expect(again.view.state.doc.toJSON()).toEqual(view.state.doc.toJSON());
  expect(view.state.schema.nodeFromJSON(view.state.doc.toJSON()).eq(view.state.doc)).toBe(true);
  expect(getHTML(view.state.doc)).toContain('<figure data-image-block="" data-align="start"><img src="/a.png" alt="A chart" width="320"><figcaption>');
});

test("an earlier version's alignments read in as an alignment, a width or a layout, and look the same", () => {
  const legacy = ["left", "right", "center", "full", "wide", "page"]
    .map((align) => `<figure data-align="${align}"><img src="/${align}.png" width="320"><figcaption></figcaption></figure>`)
    .join("");
  const { view } = page(legacy);
  expect(view.state.doc.content.content.map((n) => [n.attrs.align, n.attrs.width, n.attrs.layout])).toEqual([
    ["start", 320, null],
    ["end", 320, null],
    ["center", 320, null],
    ["center", "100%", null],
    ["center", 320, "wide"],
    ["center", 320, "full"],
  ]);
  expect(getHTML(view.state.doc)).toContain('<figure data-image-block="" data-align="center"><img src="/full.png" style="width: 100%;">');
});

test("a pasted image file uploads, with a placeholder where it will go until it is in", async () => {
  let finish!: (url: string) => void;
  const upload = vi.fn(() => new Promise<{ src: string }>((resolve) => (finish = (src) => resolve({ src }))));
  const { view, doc } = page("<p>Above</p><p></p>", upload);
  view.dispatch(view.state.tr.setSelection(NodeSelection.near(view.state.doc.resolve(8))));
  const file = new File(["png"], "chart.png", { type: "image/png" });
  const clipboardData = { files: [file], getData: () => "" };
  const handled = view.someProp("handlePaste", (f) => f(view, { clipboardData } as unknown as ClipboardEvent, Slice.empty));
  expect(handled).toBe(true);
  expect(upload).toHaveBeenCalledWith(file, expect.anything());
  // Before the empty line, which stays below for the next words.
  expect(mediaUploads(view.state)).toEqual([7]);
  expect(doc()).toBe('doc(paragraph("Above"), paragraph)');

  finish("https://cdn.example/chart.png");
  await vi.waitFor(() => expect(doc()).toBe('doc(paragraph("Above"), image_block, paragraph)'));
  expect(view.state.doc.child(1).attrs.src).toBe("https://cdn.example/chart.png");
  expect(mediaUploads(view.state)).toEqual([]);
});

test("a dropped image file uploads where it lands; other files are left alone", async () => {
  const upload = vi.fn(async (file: File) => ({ src: `https://cdn.example/${file.name}` }));
  const { view, doc } = page("<p>One</p><p>Two</p>", upload);
  view.posAtCoords = () => ({ pos: 2, inside: -1 });
  const drop = (files: File[]) =>
    view.someProp("handleDrop", (f) =>
      f(view, { dataTransfer: { files }, clientX: 0, clientY: 0, preventDefault() {} } as unknown as DragEvent, Slice.empty, false),
    );
  expect(drop([new File(["%PDF"], "doc.pdf", { type: "application/pdf" })])).toBeFalsy();
  expect(drop([new File(["gif"], "cat.gif", { type: "image/gif" })])).toBe(true);
  await vi.waitFor(() => expect(doc()).toBe('doc(paragraph("One"), image_block, paragraph("Two"))'));
  expect(upload).toHaveBeenCalledTimes(1);
  expect(view.state.doc.child(1).attrs.src).toBe("https://cdn.example/cat.gif");
});

test("an image's address pasted on an empty line becomes the image; in an empty code block it stays text", () => {
  const { view, doc, select } = page("<p></p><pre><code></code></pre>");
  const paste = (text: string) =>
    view.someProp("handlePaste", (f) =>
      f(view, { clipboardData: { files: [], getData: (t: string) => (t === "text/plain" ? text : "") } } as unknown as ClipboardEvent, Slice.empty),
    );
  select(3);
  expect(paste("https://example.com/photo.jpg")).toBeFalsy();
  select(1);
  expect(paste("https://example.com/page")).toBeFalsy();
  expect(paste("https://example.com/photo.jpg?w=800")).toBe(true);
  expect(doc()).toBe("doc(image_block, code_block)");
});

test("the / menu's Image takes an empty line's place and waits for its image; Enter in the caption starts the next line", () => {
  const { view, doc, run, press, type, select } = page("<p></p>");
  select(1);
  run(insertImage());
  expect(doc()).toBe("doc(image_block, paragraph)");
  expect(view.state.selection).toBeInstanceOf(NodeSelection);

  press("Mod-Alt-m");
  type("A caption");
  press("Enter");
  expect(doc()).toBe('doc(image_block("A caption"), paragraph, paragraph)');
  expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
});
