import { getHTML, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { pasteLinkAs, pasteLinkChoicesOf, pastedLinkOf } from "@editor-components/extensions/link";
import { DOMParser, Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineVideo, insertMedia, setMediaLink } from "@editor-components/media";
import {
  type BookmarkMetadata,
  builtinProviders,
  defineEmbed,
  type EmbedOptions,
  embedFrameAttrs,
  insertBookmark,
  isBookmarkPending,
  parseEmbedURL,
  resolveEmbed,
  setEmbedAttrs,
} from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string, options?: EmbedOptions) => (current = setup(union(defineBasicExtension(), defineEmbed(options)), content));
afterEach(() => current?.destroy());

/** Paste plain text as the browser would hand it over; jsdom has no ClipboardEvent. */
function pasteText(view: EditorView, text: string) {
  const event = Object.assign(new Event("paste"), { clipboardData: { getData: (t: string) => (t === "text/plain" ? text : "") } });
  if (!view.someProp("handlePaste", (f) => f(view, event as unknown as ClipboardEvent, Slice.empty))) view.dispatch(view.state.tr.insertText(text));
}

/** Paste HTML in at the selection, as one transaction. */
function pasteHTML(view: EditorView, html: string) {
  const div = document.createElement("div");
  div.innerHTML = html;
  view.dispatch(view.state.tr.replaceSelection(DOMParser.fromSchema(view.state.schema).parseSlice(div)));
}

const src = (url: string) => resolveEmbed(url, builtinProviders)?.src ?? null;

test("links from each provider resolve to its player or embed page", () => {
  expect(src("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90");
  expect(src("youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  expect(resolveEmbed("https://youtube.com/shorts/dQw4w9WgXcQ", builtinProviders)?.aspectRatio).toBe(9 / 16);
  expect(src("https://vimeo.com/76979871/abc123")).toBe("https://player.vimeo.com/video/76979871?h=abc123&dnt=1");
  expect(src("https://www.loom.com/share/0123abcd")).toBe("https://www.loom.com/embed/0123abcd");
  expect(src("https://www.figma.com/design/AbC123/My-file")).toMatch(/^https:\/\/www\.figma\.com\/embed\?embed_host=share&url=/);
  expect(src("https://codepen.io/someone/pen/xyzAB")).toBe("https://codepen.io/someone/embed/xyzAB?default-tab=result");
  expect(src("https://www.google.com/maps/place/Golden+Gate+Bridge/@37.8,-122.4,14z")).toBe(
    "https://www.google.com/maps?q=Golden+Gate+Bridge&z=14&output=embed",
  );
  expect(src("https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC")).toBe("https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC");
  expect(src("https://x.com/someone/status/1234567890")).toBe("https://platform.twitter.com/embed/Tweet.html?id=1234567890&dnt=true");
  // Not theirs, or not a video: no provider takes it.
  expect(src("https://www.youtube.com/@someone")).toBeNull();
  expect(src("https://example.com/page")).toBeNull();
});

test("only https links embed; script, data, http and credentials never do", () => {
  for (const bad of ["javascript:alert(1)", "java\tscript:alert(1)", "data:text/html,<p>", "http://youtu.be/dQw4w9WgXcQ", "https://me:pw@youtu.be/dQw4w9WgXcQ"])
    expect(parseEmbedURL(bad), bad).toBeNull();
  // A frame on the page's own origin can't have both scripts and its origin, or it could lift its sandbox.
  const resolved = resolveEmbed("https://youtu.be/dQw4w9WgXcQ", builtinProviders)!;
  expect(embedFrameAttrs(resolved, "https://www.youtube-nocookie.com").sandbox).not.toContain("allow-same-origin");
  expect(embedFrameAttrs(resolved, "https://example.com")).toMatchObject({ referrerPolicy: "strict-origin-when-cross-origin", loading: "lazy" });
});

test("an embed stores only its link and box; its frame is what a provider makes of the link, never a stored address", () => {
  const { view } = page(
    "<p>a</p>" +
      '<figure data-node="embed" data-url="https://youtu.be/dQw4w9WgXcQ" data-provider="youtube"><iframe src="https://evil.example/x"></iframe></figure>',
  );
  pasteHTML(view, '<iframe src="https://evil.example/x"></iframe><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>');
  const embeds = view.state.doc.children.filter((n) => n.type.name === "embed");
  expect(embeds.map((n) => n.attrs.url)).toEqual(["https://evil.example/x", "https://www.youtube.com/embed/dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ"]);
  expect(embeds[2]!.attrs).toEqual({ url: "https://youtu.be/dQw4w9WgXcQ", width: null, align: "center", aspectRatio: null, layout: null, height: null });
  const html = getHTML(view.state.doc);
  expect(html).not.toContain('<iframe src="https://evil.example');
  expect(html).not.toContain("allow-same-origin");
  expect(html).toContain('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
});

test("a link pasted on an empty line stays a link and the paste menu offers a bookmark and an embed; undo gives the link back", () => {
  const { view, doc, press } = page("<p></p>");
  pasteText(view, "https://youtu.be/dQw4w9WgXcQ");
  expect(doc()).toBe('doc(paragraph(link("https://youtu.be/dQw4w9WgXcQ")))');
  expect(pastedLinkOf(view.state)?.url).toBe("https://youtu.be/dQw4w9WgXcQ");
  expect(pasteLinkChoicesOf(view.state)).toEqual(["bookmark", "embed", "link"]);
  pasteLinkAs("embed")(view.state, view.dispatch);
  expect(doc()).toMatch(/^doc\(embed/);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Mod-z");
  expect(doc()).toBe('doc(paragraph(link("https://youtu.be/dQw4w9WgXcQ")))');
});

test("a link no provider takes is offered as a bookmark, and one pasted in a line of text as neither", () => {
  const { view, doc } = page("<p></p>");
  pasteText(view, "https://example.com/page");
  expect(pasteLinkChoicesOf(view.state)).toEqual(["bookmark", "link"]);
  pasteLinkAs("bookmark")(view.state, view.dispatch);
  expect(doc()).toMatch(/^doc\(bookmark/);
  const text = page("<p>See</p>");
  text.select(4);
  pasteText(text.view, "https://youtu.be/dQw4w9WgXcQ");
  expect(text.doc()).toBe('doc(paragraph("See", link("https://youtu.be/dQw4w9WgXcQ")))');
  // Only a link could be made of it here, so there is nothing to offer.
  expect(pasteLinkChoicesOf(text.view.state)).toEqual([]);
});

test("with paste: embed a supported link embeds at once, and any other link stays text", () => {
  const { view, doc } = page("<p></p>", { paste: "embed" });
  pasteText(view, "https://www.loom.com/share/0123abcd");
  expect(doc()).toMatch(/^doc\(embed/);
  const next = page("<p></p>", { paste: "embed" });
  pasteText(next.view, "https://example.com/page");
  expect(next.doc()).not.toContain("embed");
});

test("a video site's link given to a video's picker makes an embed in its place, and a video file's link given to an embed makes a video", () => {
  const { view, doc, run, select, press, type } = (current = setup(union(defineBasicExtension(), defineVideo(), defineEmbed()), "<p></p>"));
  select(1);
  run(insertMedia("video"));
  press("Mod-Alt-m");
  type("Demo");
  press("Mod-Alt-m");
  expect(run(setMediaLink("https://example.com/page", {}, 0))).toBe(false);
  expect(run(setMediaLink("https://youtu.be/dQw4w9WgXcQ", {}, 0))).toBe(true);
  expect(doc()).toBe('doc(embed("Demo"), paragraph)');
  // At its provider's shape; its size changes, never its link.
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ url: "https://youtu.be/dQw4w9WgXcQ", aspectRatio: 16 / 9 });
  expect(run(setEmbedAttrs({ height: 240, url: "https://example.com" }, 0))).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ url: "https://youtu.be/dQw4w9WgXcQ", height: 240 });

  expect(run(setMediaLink("https://cdn.example/clip.mp4", {}, 0))).toBe(true);
  expect(doc()).toBe('doc(video("Demo"), paragraph)');
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
});

test("a bookmark is pending only while fetchBookmark looks it up; one it found nothing for, or never asked about, shows its link", async () => {
  const answers: ((meta: BookmarkMetadata | null) => void)[] = [];
  const asked: string[] = [];
  const { view } = page("<p></p>", {
    fetchBookmark: (url) => {
      asked.push(url);
      return new Promise((resolve) => answers.push(resolve));
    },
  });
  const url = "https://example.com/";
  insertBookmark(url)(view.state, view.dispatch);
  expect(isBookmarkPending(view.state, url)).toBe(true);
  expect(asked).toEqual([url]);
  answers[0]!(null);
  await Promise.resolve();
  await Promise.resolve();
  expect(isBookmarkPending(view.state, url)).toBe(false);
  expect(view.state.doc.children.find((n) => n.type.name === "bookmark")?.attrs.title).toBeNull();
  // Put in again, it isn't asked about twice, so it isn't loading.
  insertBookmark(url)(view.state, view.dispatch);
  expect(isBookmarkPending(view.state, url)).toBe(false);
  expect(asked).toEqual([url]);

  // A bookmark found in content nobody here put in, and an editor with no fetchBookmark, aren't loading.
  const other = page('<figure data-node="bookmark"><a href="https://prosemirror.net/"></a></figure>');
  expect(isBookmarkPending(other.view.state, "https://prosemirror.net/")).toBe(false);
});

test("a lookup that finds a title fills in the card, outside the undo history, and is no longer pending", async () => {
  let answer: (meta: BookmarkMetadata | null) => void = () => {};
  const { view } = page("<p></p>", { fetchBookmark: () => new Promise((resolve) => (answer = resolve)) });
  const url = "https://example.com/";
  insertBookmark(url)(view.state, view.dispatch);
  expect(isBookmarkPending(view.state, url)).toBe(true);
  answer({ title: " Example ", description: "A page." });
  await Promise.resolve();
  await Promise.resolve();
  expect(isBookmarkPending(view.state, url)).toBe(false);
  const bookmark = view.state.doc.children.find((n) => n.type.name === "bookmark")!;
  expect(bookmark.attrs).toMatchObject({ title: "Example", description: "A page." });
});
