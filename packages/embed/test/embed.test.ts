import { createState, mode, parseContent, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { resolveExtension } from "@editor-components/core/binding";
import { basicSetup } from "@editor-components/basic";
import { link } from "@editor-components/extensions/link";
import { DOMParser, DOMSerializer, Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { image, video, mediaBlock } from "@editor-components/media";
import { type BookmarkMetadata, embed, type EmbedOptions, type EmbedProvider, embedProvider } from "../src";
import { embedFrameAttrs, isBookmarkPending, parseEmbedURL, resolveEmbed } from "#internal";

import { setup, tagged } from "@editor-components/test-utils";

const b = tagged(union(basicSetup(), video(), embed()));

/** An app's own provider, as the package has none: `https://video.example/v/<id>` plays from `https://player.example/<id>`. */
const player: EmbedProvider = {
  name: "player",
  title: "Player",
  match(url) {
    const id = url.hostname === "video.example" ? /^\/v\/(\w+)$/.exec(url.pathname)?.[1] : null;
    return id ? { src: `https://player.example/${id}`, aspectRatio: 16 / 9 } : null;
  },
  sandbox: ["allow-scripts", "allow-same-origin", "allow-popups"],
  allow: ["fullscreen"],
};
const VIDEO = "https://video.example/v/abc";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1], options?: EmbedOptions) =>
  (current = setup(union(basicSetup(), embed({ providers: [player], ...options })), content));
afterEach(() => current?.destroy());

/** Paste plain text as the browser would hand it over; jsdom has no ClipboardEvent. */
function pasteText(view: EditorView, text: string) {
  const event = Object.assign(new Event("paste"), { clipboardData: { getData: (t: string) => (t === "text/plain" ? text : "") } });
  if (!view.someProp("handlePaste", (f) => f(view, event as unknown as ClipboardEvent, Slice.empty, false))) view.dispatch(view.state.tr.insertText(text));
}

/** Paste HTML in at the selection, as one transaction. */
function pasteHTML(view: EditorView, html: string) {
  const div = document.createElement("div");
  div.innerHTML = html;
  view.dispatch(view.state.tr.replaceSelection(DOMParser.fromSchema(view.state.schema).parseSlice(div)));
}

/** The state's HTML, its embeds framed by its providers, as saved HTML is. */
const savedHTML = (state: EditorState) => htmlOf(state.doc, { serializer: embed.serializer(DOMSerializer.fromSchema(state.schema), embedProvider.get(state)) });

test("with no providers, links become bookmarks or links", () => {
  // with no providers nothing embeds: a pasted link is offered as a bookmark or a link, and saved as its link
  const { view, doc, run } = (current = setup(union(basicSetup(), embed()), b.doc(b.p())));
  expect(resolveEmbed(VIDEO, [])).toBeNull();
  expect(run(embed.insert(VIDEO))).toBe(false);
  pasteText(view, VIDEO);
  expect(link.pasteChoicesOf(view.state)).toEqual(["bookmark", "link"]);
  expect(doc()).toBe(`doc(paragraph(link("${VIDEO}")))`);
  // An embed in the content stays, as its link: no frame in the HTML.
  const saved = setup(union(basicSetup(), embed()), `<figure data-node="embed" data-url="${VIDEO}"></figure>`);
  expect(saved.view.state.doc.firstChild?.attrs.url).toBe(VIDEO);
  expect(htmlOf(saved.view.state.doc)).not.toContain("<iframe");
  saved.destroy();
});

test("an app's provider embeds links that round-trip HTML", () => {
  // an app's provider embeds its links, and its frame round-trips through HTML, from the link
  const { view, run } = page(b.doc(b.p()));
  expect(run(embed.insert(VIDEO))).toBe(true);
  const html = savedHTML(view.state);
  expect(html).toContain('data-provider="player"');
  expect(html).toContain('<iframe data-slot="embed-frame" src="https://player.example/abc" sandbox="allow-scripts allow-popups"');
  // Parsed back: the link and box, never the frame's address.
  const again = page(html);
  expect(again.view.state.doc.firstChild?.attrs).toMatchObject({ url: VIDEO, aspectRatio: 16 / 9 });
  expect(savedHTML(again.view.state)).toBe(html);
  // A provider added from elsewhere frames its links in HTML too.
  const extra = createState(union(basicSetup(), embed(), embedProvider.of(player)), { content: html });
  expect(savedHTML(extra)).toBe(html);
  // An editor without it frames nothing, and the schema's own HTML frames nothing: a node can't know the providers.
  expect(savedHTML(createState(union(basicSetup(), embed()), { content: html }))).not.toContain("<iframe");
  expect(htmlOf(view.state.doc)).not.toContain("<iframe");
  // Two editors on one schema each frame with their own providers, in either order.
  const shared = createState(union(basicSetup(), embed()), { schema: view.state.schema, content: html });
  expect(savedHTML(shared)).not.toContain("<iframe");
  expect(savedHTML(view.state)).toBe(html);
});

test("unsafe frames are refused; sandbox and allow are cut", () => {
  // a provider's unsafe frame is refused, and its sandbox and allow are cut to what an embed may have
  const unsafe = (src: string): EmbedProvider => ({ name: "bad", title: "Bad", match: () => ({ src }), sandbox: ["allow-scripts"] });
  for (const src of [
    "javascript:alert(1)",
    "http://player.example/x",
    "data:text/html,<p>",
    "https://me:pw@player.example/x",
    "/relative",
    "https://localhost/x",
  ])
    expect(resolveEmbed(VIDEO, [unsafe(src), player])?.provider.name, src).toBe("player");
  const { schema } = resolveExtension(union(basicSetup(), embed({ providers: [unsafe("javascript:alert(1)")] })));
  expect(htmlOf(schema.node("doc", null, [schema.node("embed", { url: VIDEO })]))).not.toContain("<iframe");

  const greedy: EmbedProvider = {
    ...player,
    sandbox: [
      "allow-scripts",
      "allow-top-navigation",
      "allow-top-navigation-by-user-activation",
      "allow-modals",
      "allow-downloads",
      "allow-forms",
      "bad token",
    ],
    allow: ["fullscreen", "camera *", "geolocation 'self' https://evil.example"],
  };
  const frame = embedFrameAttrs(resolveEmbed(VIDEO, [greedy])!, "https://app.example");
  expect(frame.sandbox).toBe("allow-scripts allow-forms");
  expect(frame.allow).toBe("fullscreen");
});

test("a frame's sandbox is what its browser knows, on every path", () => {
  // a frame drawn where its browser is unknown (saved HTML, a server, hydrating) gets only allowances every browser knows; a live one, what its own supports
  const asks: EmbedProvider = { ...player, sandbox: ["allow-scripts", "allow-same-origin", "allow-presentation"] };
  const { view } = page(b.doc(b.p()), { providers: [asks] });
  embed.insert(VIDEO)(view.state, view.dispatch);
  expect(savedHTML(view.state)).toContain('sandbox="allow-scripts"');
  const resolved = resolveEmbed(VIDEO, [asks])!;
  expect(embedFrameAttrs(resolved, null).sandbox).toBe("allow-scripts");
  expect(embedFrameAttrs(resolved, "https://app.example").sandbox).toBe("allow-scripts allow-same-origin");
  const knows = (supported: string[]) => {
    const doc = document.implementation.createHTMLDocument();
    const create = doc.createElement.bind(doc);
    doc.createElement = ((name: string) => {
      const element = create(name);
      if (name === "iframe") Object.defineProperty(element, "sandbox", { value: { supports: (token: string) => supported.includes(token) } });
      return element;
    }) as typeof doc.createElement;
    return doc;
  };
  expect(embedFrameAttrs(resolved, "https://app.example", knows(["allow-scripts", "allow-same-origin"])).sandbox).toBe("allow-scripts allow-same-origin");
  expect(embedFrameAttrs(resolved, "https://app.example", knows(["allow-scripts", "allow-same-origin", "allow-presentation"])).sandbox).toBe(
    "allow-scripts allow-same-origin allow-presentation",
  );
});

test("the generic provider is opt-in and never offered", () => {
  // the generic provider stays opt-in, after the app's, and the paste menu never offers it
  expect(page(b.doc(b.p())).run(embed.insert("https://example.com/page"))).toBe(false);
  const { view, run } = page(b.doc(b.p()), { generic: true });
  expect(run(embed.insert("https://example.com/page"))).toBe(true);
  expect(savedHTML(view.state)).toContain('data-provider="iframe"');
  const choices = page(b.doc(b.p()), { generic: true });
  pasteText(choices.view, "https://example.com/page");
  expect(link.pasteChoicesOf(choices.view.state)).toEqual(["bookmark", "link"]);
  // The app's provider still takes its links first.
  run(embed.insert(VIDEO));
  expect(savedHTML(view.state)).toContain('data-provider="player"');
});

test("only https links embed", () => {
  for (const bad of [
    "javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<p>",
    "http://video.example/v/abc",
    "https://me:pw@video.example/v/abc",
    "/logo.png",
    "./logo.png",
  ])
    expect(parseEmbedURL(bad), bad).toBeNull();
  // A frame on the page's own origin can't have both scripts and its origin, or it could lift its sandbox.
  const resolved = resolveEmbed(VIDEO, [player])!;
  expect(embedFrameAttrs(resolved, "https://player.example").sandbox).not.toContain("allow-same-origin");
  expect(embedFrameAttrs(resolved, "https://example.com")).toMatchObject({ referrerPolicy: "strict-origin-when-cross-origin", loading: "lazy" });
});

test("an embed stores only its link and box", () => {
  // an embed stores only its link and box; its frame is what a provider makes of the link, never a stored address
  const { view } = page(`<p>a</p><figure data-node="embed" data-url="${VIDEO}" data-provider="player"><iframe src="https://evil.example/x"></iframe></figure>`);
  pasteHTML(view, '<iframe src="https://evil.example/x"></iframe><iframe src="https://video.example/v/xyz"></iframe>');
  const embeds = view.state.doc.children.filter((n) => n.type.name === "embed");
  expect(embeds.map((n) => n.attrs.url)).toEqual(["https://evil.example/x", "https://video.example/v/xyz", VIDEO]);
  expect(embeds[2]!.attrs).toEqual({ url: VIDEO, width: null, align: "center", aspectRatio: null, layout: null, height: null });
  const html = savedHTML(view.state);
  expect(html).not.toContain('src="https://evil.example');
  expect(html).not.toContain("allow-same-origin");
  expect(html).toContain('<iframe data-slot="embed-frame" src="https://player.example/xyz"');
});

test("a link on an empty line offers bookmark and embed", () => {
  // a link pasted on an empty line stays a link and the paste menu offers a bookmark and an embed; undo gives the link back
  const { view, doc, press } = page(b.doc(b.p()));
  pasteText(view, "https://video.example/v/abc");
  expect(doc()).toBe('doc(paragraph(link("https://video.example/v/abc")))');
  expect(link.pastedOf(view.state)?.url).toBe("https://video.example/v/abc");
  expect(link.pasteChoicesOf(view.state)).toEqual(["bookmark", "embed", "link"]);
  link.pasteAs("embed")(view.state, view.dispatch);
  expect(doc()).toMatch(/^doc\(embed/);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Mod-z");
  expect(doc()).toBe('doc(paragraph(link("https://video.example/v/abc")))');
});

test("unembeddable links offer a bookmark, or nothing inline", () => {
  // a link no provider takes is offered as a bookmark, and one pasted in a line of text as neither
  const { view, doc } = page(b.doc(b.p()));
  pasteText(view, "https://example.com/page");
  expect(link.pasteChoicesOf(view.state)).toEqual(["bookmark", "link"]);
  link.pasteAs("bookmark")(view.state, view.dispatch);
  expect(doc()).toMatch(/^doc\(bookmark/);
  const text = page(b.doc(b.p("See")));
  text.select(4);
  pasteText(text.view, "https://video.example/v/abc");
  expect(text.doc()).toBe('doc(paragraph("See", link("https://video.example/v/abc")))');
  // Only a link could be made of it here, so there is nothing to offer.
  expect(link.pasteChoicesOf(text.view.state)).toEqual([]);
});

test("paste: embed embeds supported links at once", () => {
  const { view, doc } = page(b.doc(b.p()), { paste: "embed" });
  pasteText(view, "https://video.example/v/abc");
  expect(doc()).toMatch(/^doc\(embed/);
  const next = page(b.doc(b.p()), { paste: "embed" });
  pasteText(next.view, "https://example.com/page");
  expect(next.doc()).not.toContain("embed");
});

test("video pickers and embeds swap by link kind", () => {
  // a video site's link given to a video's picker makes an embed in its place, and a video file's link given to an embed makes a video
  const { view, doc, run, select, press, type } = (current = setup(union(basicSetup(), video(), embed({ providers: [player] })), b.doc(b.p())));
  select(1);
  run(mediaBlock.insert("video"));
  press("Mod-Alt-m");
  type("Demo");
  press("Mod-Alt-m");
  expect(run(mediaBlock.setLink("https://example.com/page", { pos: 0 }))).toBe(false);
  expect(run(mediaBlock.setLink("https://video.example/v/abc", { pos: 0 }))).toBe(true);
  expect(doc()).toBe('doc(embed("Demo"), paragraph)');
  // At its provider's shape; its size changes, never its link.
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ url: "https://video.example/v/abc", aspectRatio: 16 / 9 });
  expect(run(embed.setAttrs({ height: 240, url: "https://example.com" }, 0))).toBe(true);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ url: "https://video.example/v/abc", height: 240 });

  expect(run(mediaBlock.setLink("https://cdn.example/clip.mp4", { pos: 0 }))).toBe(true);
  expect(doc()).toBe('doc(video("Demo"), paragraph)');
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
});

test("a bookmark is pending only during fetchBookmark", async () => {
  // a bookmark is pending only while fetchBookmark looks it up; one it found nothing for gets an empty title, and one never asked about shows its link
  const answers: ((meta: BookmarkMetadata | null) => void)[] = [];
  const asked: string[] = [];
  const { view } = page(b.doc(b.p()), {
    fetchBookmark: (url) => {
      asked.push(url);
      return new Promise((resolve) => answers.push(resolve));
    },
  });
  const url = "https://example.com/";
  embed.insertBookmark(url)(view.state, view.dispatch);
  expect(isBookmarkPending(view.state, url)).toBe(true);
  expect(asked).toEqual([url]);
  // Put in again while it is looked up, it isn't asked about twice.
  embed.insertBookmark(url)(view.state, view.dispatch);
  expect(asked).toEqual([url]);
  answers[0]!(null);
  await Promise.resolve();
  await Promise.resolve();
  expect(isBookmarkPending(view.state, url)).toBe(false);
  expect(view.state.doc.children.filter((n) => n.type.name === "bookmark").map((n) => n.attrs.title)).toEqual(["", ""]);

  // A bookmark found in content nobody here put in, and an editor with no fetchBookmark, aren't loading.
  const other = page('<figure data-node="bookmark"><a href="https://prosemirror.net/"></a></figure>');
  expect(isBookmarkPending(other.view.state, "https://prosemirror.net/")).toBe(false);
});

test("relative bookmark pictures resolve; unsafe ones drop", async () => {
  // a looked-up picture given as a path is resolved against the bookmark's page, as its Markdown reads one; an unsafe one is dropped
  let answer!: (meta: BookmarkMetadata | null) => void;
  const { view } = page(b.doc(b.p()), { fetchBookmark: () => new Promise((resolve) => (answer = resolve)) });
  embed.insertBookmark("https://example.com/post/1")(view.state, view.dispatch);
  answer({ title: "Post", image: "/og.png", icon: "javascript:alert(1)" });
  await Promise.resolve();
  await Promise.resolve();
  const bookmark = view.state.doc.children.find((n) => n.type.name === "bookmark");
  expect(bookmark?.attrs).toMatchObject({ title: "Post", image: "https://example.com/og.png", icon: null });
});

test("a later bookmark of a known link gets its card", async () => {
  // a bookmark of a link already looked up, put in later, gets its card; a lookup that failed is tried again by the next one
  const answers: ((meta: BookmarkMetadata | null) => void)[] = [];
  const failures: (() => void)[] = [];
  let fail = false;
  const { view } = page(b.doc(b.p()), {
    fetchBookmark: () => new Promise((resolve, reject) => (fail ? failures.push(() => reject(new Error("offline"))) : answers.push(resolve))),
  });
  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };
  // Each on a line of its own below the others, not in place of the one selected.
  const insert = (url: string) => {
    view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)));
    embed.insertBookmark(url)(view.state, view.dispatch);
  };
  const titles = () => view.state.doc.children.filter((n) => n.type.name === "bookmark").map((n) => n.attrs.title);
  const url = "https://example.com/";
  insert(url);
  answers[0]!({ title: "Example" });
  await settle();
  insert(url);
  answers[1]!({ title: "Example" });
  await settle();
  expect(titles()).toEqual(["Example", "Example"]);

  const other = "https://example.org/";
  fail = true;
  insert(other);
  failures[0]!();
  await settle();
  expect(isBookmarkPending(view.state, other)).toBe(false);
  fail = false;
  insert(other);
  expect(isBookmarkPending(view.state, other)).toBe(true);
  answers[2]!({ title: "Other" });
  await settle();
  expect(titles().filter((title) => title !== "Example")).toEqual(["Other", "Other"]);
});

test("a found title fills the card outside undo history", async () => {
  // a lookup that finds a title fills in the card, outside the undo history, and is no longer pending
  let answer: (meta: BookmarkMetadata | null) => void = () => {};
  const { view } = page(b.doc(b.p()), { fetchBookmark: () => new Promise((resolve) => (answer = resolve)) });
  const url = "https://example.com/";
  embed.insertBookmark(url)(view.state, view.dispatch);
  expect(isBookmarkPending(view.state, url)).toBe(true);
  answer({ title: " Example ", description: "A page." });
  await Promise.resolve();
  await Promise.resolve();
  expect(isBookmarkPending(view.state, url)).toBe(false);
  const bookmark = view.state.doc.children.find((n) => n.type.name === "bookmark")!;
  expect(bookmark.attrs).toMatchObject({ title: "Example", description: "A page." });
});

test("a lookup fills the card in every mode", async () => {
  // a lookup settles, and fills the card, in every mode: the fill is the editor's own write
  let answer: (meta: BookmarkMetadata | null) => void = () => {};
  current = setup(union(basicSetup(), embed({ fetchBookmark: () => new Promise((resolve) => (answer = resolve)) }), mode({ mode: "edit" })), ({ doc, p }) =>
    doc(p()),
  );
  const { view } = current;
  const url = "https://example.com/";
  embed.insertBookmark(url)(view.state, view.dispatch);
  mode.set("view")(view.state, view.dispatch);
  answer({ title: "Example" });
  await Promise.resolve();
  await Promise.resolve();
  expect(isBookmarkPending(view.state, url)).toBe(false);
  expect(view.state.doc.children.find((n) => n.type.name === "bookmark")?.attrs.title).toBe("Example");
});

test("a bookmark with a picture round-trips its HTML", () => {
  // a bookmark with a picture survives its HTML as a bookmark, with images defined before it
  const { schema } = createState(union(basicSetup(), image(), embed()));
  const bookmark = schema.node("bookmark", { url: "https://example.com/", title: "Ex", image: "https://example.com/og.png" }, schema.text("cap"));
  const back = parseContent(schema, htmlOf(schema.node("doc", null, [bookmark]))).firstChild!;
  expect(back.type.name).toBe("bookmark");
  expect(back.attrs).toEqual(bookmark.attrs);
});

test("a bookmark's title round-trips its HTML", () => {
  // a bookmark's title survives its HTML: none stays none, so a pasted card is still looked up, and an empty one stays empty
  const { schema } = createState(union(basicSetup(), embed()));
  const url = "https://example.com/";
  for (const title of [null, "", "Example"]) {
    const html = htmlOf(schema.node("doc", null, [schema.node("bookmark", { url, title })]));
    expect(parseContent(schema, html).firstChild!.attrs.title).toBe(title);
  }
});

test("HTML bookmarks resolve pictures like link ones", () => {
  // a bookmark read from HTML takes its pictures as one made from a link does: paths against its page, unsafe ones dropped
  const state = createState(union(basicSetup(), embed()));
  const div = document.createElement("div");
  div.innerHTML =
    '<figure data-node="bookmark" data-url="https://site.example/a/page"><a href="https://site.example/a/page"><span data-slot="bookmark-title">T</span>' +
    '<img data-slot="bookmark-icon" src="/favicon.ico"><img data-slot="bookmark-image" src="javascript:alert(1)"></a><figcaption></figcaption></figure>';
  const bookmark = DOMParser.fromSchema(state.schema).parse(div).firstChild;
  expect(bookmark?.attrs).toMatchObject({ url: "https://site.example/a/page", icon: "https://site.example/favicon.ico", image: null });
});

test("bookmarkPicture is the package's own, not an export", async () => {
  expect(Object.keys(await import("../src"))).not.toContain("bookmarkPicture");
});
