import { getHTML, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { DOMParser, Slice } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import {
  builtinProviders,
  defineEmbed,
  type EmbedOptions,
  embedFrameAttrs,
  insertEmbed,
  parseEmbedURL,
  pasteAs,
  pasteChoices,
  pastedLink,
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

test("an iframe in pasted HTML keeps its frame only when a provider takes its address", () => {
  const { view } = page("<p>a</p>");
  pasteHTML(view, '<iframe src="https://evil.example/x"></iframe><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>');
  const embeds = view.state.doc.children.filter((n) => n.type.name === "embed");
  expect(embeds).toHaveLength(2);
  const [evil, video] = embeds;
  expect(evil!.attrs).toMatchObject({ src: "", provider: null });
  expect(video!.attrs).toMatchObject({ src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", provider: "youtube", aspect: 16 / 9 });
  expect(getHTML(view.state.doc)).not.toContain('<iframe src="https://evil.example');
});

test("a loaded embed frames only what a provider makes of its link, never its stored src", () => {
  const { view } = page(
    '<figure data-embed data-url="https://youtu.be/dQw4w9WgXcQ" data-provider="youtube"><iframe src="https://evil.example/x"></iframe></figure>',
  );
  expect(view.dom.querySelector("iframe")?.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  const html = getHTML(view.state.doc);
  expect(html).not.toContain("evil.example");
  expect(html).not.toContain("allow-same-origin");
});

test("a link pasted on an empty line stays a link and is offered as an embed; undo gives the link back", () => {
  const { view, doc, press } = page("<p></p>");
  pasteText(view, "https://youtu.be/dQw4w9WgXcQ");
  expect(doc()).toBe('doc(paragraph(link("https://youtu.be/dQw4w9WgXcQ")))');
  expect(pastedLink(view.state)?.url).toBe("https://youtu.be/dQw4w9WgXcQ");
  expect(pasteChoices(view.state).map((c) => c.kind)).toEqual(["embed", "bookmark", "link"]);
  pasteAs("embed")(view.state, view.dispatch);
  expect(doc()).toMatch(/^doc\(embed/);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Mod-z");
  expect(doc()).toBe('doc(paragraph(link("https://youtu.be/dQw4w9WgXcQ")))');
});

test("with paste: embed a supported link embeds at once, and any other link stays text", () => {
  const { view, doc } = page("<p></p>", { paste: "embed" });
  pasteText(view, "https://www.loom.com/share/0123abcd");
  expect(doc()).toMatch(/^doc\(embed/);
  const next = page("<p></p>", { paste: "embed" });
  pasteText(next.view, "https://example.com/page");
  expect(next.doc()).not.toContain("embed");
});

test("setEmbedAttrs changes what it is given, leaves what is undefined, and never the url", () => {
  const { view, run, select } = page("<p></p>");
  select(1);
  run(insertEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
  const before = view.state.doc.firstChild!.attrs;
  expect(run(setEmbedAttrs(0, { height: 240, aspect: undefined, url: "https://example.com" }))).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toEqual({ ...before, height: 240 });
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
});
