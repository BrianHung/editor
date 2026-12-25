import { deleteBackward, enter, keymap, Prec, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { file, image, video, mediaBlock } from "../src";

const docs = tagged(union(basicSetup(), image(), video(), file()));

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(union(basicSetup(), image(), video(), file()), content));
afterEach(() => current?.destroy());

test("media round-trip HTML and drop unsafe sources", () => {
  // images, videos and files read in from HTML with their shape, write out as they came, and drop unsafe sources
  const html =
    '<figure data-align="start" data-aspect-ratio="1.7778"><img src="/a.png" alt="A chart" width="320"><figcaption>Sales <strong>up</strong></figcaption></figure>' +
    '<p><img src="/b.png" alt="" width="400" height="300"></p>' +
    '<p>An <img src="/c.png" alt="icon"> in a line</p>' +
    '<figure data-node="video"><video src="https://cdn.example/a.mp4" poster="data:image/png;base64,iVBORw0KGgo="></video><figcaption>Launch</figcaption></figure>' +
    '<video><source src="https://cdn.example/b.webm"></video><video src="javascript:alert(1)"></video><figure data-node="video"><video src="javascript:alert(1)"></video></figure>' +
    '<div data-node="file" data-size="4"><a href="https://cdn.example/r.pdf" download="r.pdf">r.pdf</a></div>';
  const { view, doc } = page(html);
  expect(doc()).toBe('doc(image("Sales ", strong("up")), image, paragraph("An ", image_inline, " in a line"), video("Launch"), video, video, file)');
  const [figure, lone, line, video, bare, unsafe, file] = view.state.doc.children;
  expect(figure!.attrs).toEqual({
    src: "/a.png",
    alt: "A chart",
    title: null,
    width: 320,
    align: "start",
    aspectRatio: 1.7778,
    layout: null,
    upload: null,
    uploadName: null,
  });
  expect(lone!.attrs).toMatchObject({ src: "/b.png", alt: "", width: 400, aspectRatio: 1.3333 });
  expect(line!.child(1).attrs).toEqual({ src: "/c.png", alt: "icon", title: null });
  expect(video!.attrs).toMatchObject({ src: "https://cdn.example/a.mp4", poster: "data:image/png;base64,iVBORw0KGgo=" });
  expect([bare!.attrs.src, unsafe!.attrs.src]).toEqual(["https://cdn.example/b.webm", ""]);
  expect(file!.attrs).toMatchObject({ src: "https://cdn.example/r.pdf", name: "r.pdf", size: 4 });

  // Its height from its shape, so a page keeps the box before the picture loads.
  expect(htmlOf(view.state.doc)).toContain(
    '<figure data-node="image" data-align="start" data-aspect-ratio="1.7778"><img data-slot="media-image" src="/a.png" alt="A chart" width="320" height="180">',
  );
  // Out and back in, and through JSON, nothing changes.
  const again = page(htmlOf(view.state.doc));
  expect(again.view.state.doc.toJSON()).toEqual(view.state.doc.toJSON());
  expect(view.state.schema.nodeFromJSON(view.state.doc.toJSON()).eq(view.state.doc)).toBe(true);
});

test("a nameless file reads back nameless", () => {
  const { view } = page(docs.doc(docs.p()));
  const { schema } = view.state;
  const file = schema.node("file", { src: "https://cdn.example/dl", name: "" });
  const { view: back } = page(htmlOf(schema.node("doc", null, [file])));
  expect(back.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/dl", name: "" });
});

test("an image address on an empty line becomes the image", () => {
  // an image's address pasted on an empty line becomes the image; elsewhere, and in a code block, it stays text
  const { view, doc, select } = page(docs.doc(docs.p(), docs.pre()));
  const paste = (text: string) =>
    view.someProp("handlePaste", (f) =>
      f(view, { clipboardData: { files: [], getData: (t: string) => (t === "text/plain" ? text : "") } } as unknown as ClipboardEvent, Slice.empty, false),
    );
  select(3);
  expect(paste("https://example.com/photo.jpg")).toBeFalsy();
  select(1);
  expect(paste("https://example.com/page")).toBeFalsy();
  expect(paste("https://example.com/photo.jpg?w=800")).toBe(true);
  expect(doc()).toBe("doc(image, code_block)");
});

test("media block keys for caption and new lines", () => {
  // a media block's keys: ⌘⌥M goes to and from its caption, Enter in the caption or on the selected block starts a line below
  const { view, doc, run, press, type, select } = page(docs.doc(docs.p()));
  select(1);
  run(mediaBlock.insert("image"));
  expect(doc()).toBe("doc(image, paragraph)");
  expect(view.state.selection).toBeInstanceOf(NodeSelection);

  press("Mod-Alt-m");
  type("Hills");
  expect(press("Mod-Alt-m")).toBe(true);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Enter");
  type("Next");
  expect(doc()).toBe('doc(image("Hills"), paragraph("Next"), paragraph)');

  // In the caption, at its end.
  select(6);
  press("Enter");
  expect(doc()).toBe('doc(image("Hills"), paragraph, paragraph("Next"), paragraph)');
  expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
});

test("Enter and Backspace around media are core commands", () => {
  // Enter and Backspace around a media block are core's enter and deleteBackward, so a button or a phone's return key runs them too
  const { view, doc, run, select } = page('<figure><img src="/a.png"><figcaption>Hills</figcaption></figure><p>Next</p>');
  // At the start of the caption, Backspace selects the block.
  select(1);
  expect(run(deleteBackward)).toBe(true);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  // On the selected block, Enter starts a line below it.
  expect(run(enter)).toBe(true);
  expect(doc()).toBe('doc(image("Hills"), paragraph, paragraph("Next"))');
});

test("media block keys can be unbound or rebound", () => {
  current = setup(union(Prec.highest(keymap.of({ "Mod-Alt-m": null, "Mod-Alt-c": mediaBlock.toggleCaption })), basicSetup(), image()), ({ doc, p }) =>
    doc(p()),
  );
  const { view, run, press, select } = current;
  select(1);
  run(mediaBlock.insert("image"));
  expect(press("Mod-Alt-m")).toBe(false);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  expect(press("Mod-Alt-c")).toBe(true);
  expect(view.state.selection).not.toBeInstanceOf(NodeSelection);
});
