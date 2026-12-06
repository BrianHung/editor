import { getHTML, union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineImage } from "@editor-components/image";
import { mediaPicker, mediaUploads, setMediaLink } from "@editor-components/media";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { defineVideo, insertVideo } from "../src";

let current: ReturnType<typeof setup> | undefined;
const upload = vi.fn(async (file: File) => ({ src: `https://cdn.example/${file.name}` }));
const page = (content?: string) => (current = setup(union(defineBasicExtension(), defineImage({ upload }), defineVideo({ upload }), defineEmbed()), content));
afterEach(() => current?.destroy());

beforeAll(() => {
  // jsdom has no object URLs; a placeholder only needs a string.
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("a video reads from <figure> and a bare <video>, and writes out as a player; unsafe sources are dropped", () => {
  const { view, doc } = page(
    '<figure data-video data-align="start"><video src="https://cdn.example/a.mp4" poster="https://cdn.example/a.jpg" width="480"></video><figcaption>Launch</figcaption></figure>' +
      '<video><source src="https://cdn.example/b.webm"></video><video src="javascript:alert(1)"></video>',
  );
  expect(doc()).toBe('doc(video("Launch"), video)');
  expect(view.state.doc.firstChild!.attrs).toEqual({
    src: "https://cdn.example/a.mp4",
    poster: "https://cdn.example/a.jpg",
    title: null,
    width: 480,
    align: "start",
    layout: null,
  });
  expect(view.state.doc.child(1).attrs.src).toBe("https://cdn.example/b.webm");
  expect(getHTML(view.state.doc)).toContain(
    '<figure data-video="" data-align="start"><video controls="" preload="metadata" playsinline="" src="https://cdn.example/a.mp4"',
  );
});

test("a poster is checked as a picture: a data: image is kept", () => {
  const poster = "data:image/png;base64,iVBORw0KGgo=";
  const { view } = page(`<figure data-video><video src="https://cdn.example/a.mp4" poster="${poster}"></video></figure>`);
  expect(view.state.doc.firstChild!.attrs.poster).toBe(poster);
  expect(getHTML(view.state.doc)).toContain(`poster="${poster}"`);
});

test("dropped files become the block that takes each: an image, a video; others are left alone", async () => {
  const { view, doc } = page("<p>One</p>");
  view.posAtCoords = () => ({ pos: 2, inside: -1 });
  const drop = (files: File[]) =>
    view.someProp("handleDrop", (f) =>
      f(view, { dataTransfer: { files }, clientX: 0, clientY: 0, preventDefault() {} } as unknown as DragEvent, Slice.empty, false),
    );
  expect(drop([new File(["%PDF"], "doc.pdf", { type: "application/pdf" })])).toBeFalsy();
  expect(drop([new File(["gif"], "cat.gif", { type: "image/gif" }), new File(["mp4"], "clip.mp4", { type: "video/mp4" })])).toBe(true);
  expect(mediaUploads(view.state)).toHaveLength(2);
  await vi.waitFor(() => expect(doc()).toMatch(/^doc\(paragraph\("One"\), (image_block, video|video, image_block)\)$/));
  const sources = view.state.doc.children.slice(1).map((n) => n.attrs.src);
  expect(sources.sort()).toEqual(["https://cdn.example/cat.gif", "https://cdn.example/clip.mp4"]);
});

test("a video site's link given to a video's picker makes an embed, and a video file's link given to an embed makes a video", () => {
  const { view, doc, run, select, press, type } = page("<p></p>");
  select(1);
  run(insertVideo());
  expect(mediaPicker(view.state)).toBe(0);
  press("Mod-Alt-m");
  type("Demo");
  press("Mod-Alt-m");
  expect(run(setMediaLink(0, "https://example.com/page"))).toBe(false);

  expect(run(setMediaLink(0, "https://youtu.be/dQw4w9WgXcQ"))).toBe(true);
  expect(doc()).toBe('doc(embed("Demo"), paragraph)');
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ provider: "youtube" });
  expect(mediaPicker(view.state)).toBeNull();

  expect(run(setMediaLink(0, "https://cdn.example/clip.mp4"))).toBe(true);
  expect(doc()).toBe('doc(video("Demo"), paragraph)');
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
});

test("every media block has the same keys: Enter on a selected one starts a line below, ⌘⌥M leaves a caption with words", () => {
  const { view, doc, press, type } = page('<figure><img src="/a.png"><figcaption></figcaption></figure>');
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  press("Mod-Alt-m");
  type("Hills");
  expect(press("Mod-Alt-m")).toBe(true);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Enter");
  type("Next");
  expect(doc()).toBe('doc(image_block("Hills"), paragraph("Next"))');
});
