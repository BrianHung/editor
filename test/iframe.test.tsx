import { defineBasicExtension } from "@editor-components/basic";
import { defineCodeBlock } from "@editor-components/code-block";
import { defineCodeBlockViews, type UseCodeLanguageMenu, useCodeLanguageMenu } from "@editor-components/code-block/react";
import { createState, type Extension, union } from "@editor-components/core";
import { defineMath } from "@editor-components/math";
import { defineImage } from "@editor-components/media";
import { defineImageViews, useImageToolbar } from "@editor-components/media/react";
import { copyOf } from "@editor-components/message";
import { definePageAttrs } from "@editor-components/page";
import { Editor, useEditorView } from "@editor-components/react";
import { defineBlockIds } from "@editor-components/block-ids";
import { defineTableOfContents, headingsOf, scrollToHeading } from "@editor-components/toc";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { DOMParser, type Node as PMNode } from "prosemirror-model";
import { EditorView } from "prosemirror-view";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";

/*
 * Each editor here is in an iframe, and its DOM is made in the frame's document, as a node view or a
 * React part makes it: an `instanceof` against the page's `Element` or `Node` is false for all of it.
 * (prosemirror-view itself makes nodes in the page's document and moves them into the frame.)
 */

let frames: HTMLIFrameElement[] = [];
let views: EditorView[] = [];
afterEach(() => {
  cleanup();
  for (const view of views) view.destroy();
  for (const frame of frames) frame.remove();
  frames = [];
  views = [];
});

/** A new iframe's window. */
function frame(): Window & typeof globalThis {
  const iframe = document.body.appendChild(document.createElement("iframe"));
  frames.push(iframe);
  const win = iframe.contentWindow;
  if (!win) throw new Error("No frame window");
  return win as Window & typeof globalThis;
}

/** A plain view of `extension` in an iframe, its element and headings made in the frame's document. */
function viewIn(extension: Extension, content: string) {
  const win = frame();
  const mount = win.document.body.appendChild(win.document.createElement("div"));
  const heading = (node: PMNode) => {
    const dom = win.document.createElement(`h${node.attrs.level}`);
    return { dom, contentDOM: dom };
  };
  const view = new EditorView({ mount }, { state: createState(extension, { content }), nodeViews: { heading } });
  // jsdom lays nothing out: no position is under a press.
  view.posAtCoords = () => null;
  views.push(view);
  return { view, win };
}

/** `ui` rendered into an iframe. */
async function renderIn(ui: ReactNode) {
  const win = frame();
  const result = render(ui, { container: win.document.body.appendChild(win.document.createElement("div")) });
  await act(async () => {});
  return { ...result, win };
}

test("the window is another: its elements aren't the page's", () => {
  const win = frame();
  expect(win.document.createElement("p") instanceof Element).toBe(false);
});

test("page: a press in the frame holds the page still", () => {
  const { view, win } = viewIn(union(defineBasicExtension(), definePageAttrs()), "<p>One</p>");
  const still = () => view.someProp("handleScrollToSelection", (f) => f(view));
  expect(still()).toBeFalsy();
  view.dom.dispatchEvent(new win.MouseEvent("mousedown", { button: 0, bubbles: true, clientX: 5, clientY: 5 }));
  expect(still()).toBe(true);
});

test("toc: going to a heading in the frame scrolls it to the top", () => {
  const { view, win } = viewIn(union(defineBasicExtension(), defineBlockIds(), defineTableOfContents()), "<h1>Plan</h1><p>Intro</p><h2>Goals</h2>");
  const scroll = vi.fn();
  win.scrollBy = scroll;
  view.focus();
  expect(scrollToHeading(headingsOf(view.state)[1]!)(view.state, view.dispatch)).toBe(true);
  expect(scroll).toHaveBeenCalledWith({ top: expect.any(Number), behavior: "auto" });
});

test("message: a copy across two list items in the frame keeps their list", () => {
  const win = frame();
  const root = win.document.body.appendChild(win.document.createElement("div"));
  root.innerHTML = "<ol start='3'><li><p>One</p></li><li><p>Two</p></li></ol>";
  const [one, two] = [...root.querySelectorAll("p")].map((p) => p.firstChild);
  if (!one || !two) throw new Error("No text");
  const range = win.document.createRange();
  range.setStart(one, 1);
  range.setEnd(two, 2);
  const { schema } = createState(defineBasicExtension());
  expect(copyOf(range, { root, schema })?.html).toContain("<ol");
});

test("math: KaTeX pasted from the frame keeps its TeX", () => {
  const win = frame();
  const dom = win.document.createElement("div");
  dom.innerHTML =
    '<p>k <span class="katex"><math><semantics><mrow></mrow><annotation encoding="application/x-tex">a+b</annotation></semantics></math></span></p>';
  const { schema } = createState(union(defineBasicExtension(), defineMath()));
  expect(DOMParser.fromSchema(schema).parse(dom).toString()).toBe('doc(paragraph("k ", math_inline("a+b")))');
});

let view: EditorView;
let toolbar: ReturnType<typeof useImageToolbar>;
function ImageProbe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  toolbar = useImageToolbar();
  return null;
}

async function image(content: string) {
  const result = await renderIn(
    <Editor.Root extension={union(defineBasicExtension(), defineImage(), defineImageViews())} defaultContent={content}>
      <ImageProbe />
      <Editor.Content />
    </Editor.Root>,
  );
  // jsdom lays nothing out: no position is under a press.
  view.posAtCoords = () => null;
  return result;
}

test("media: a button in the frame's image doesn't select it; a press on the image does", async () => {
  const { container } = await image('<figure><img src="/a.png"><figcaption></figcaption></figure>');
  const frameDiv = container.querySelector("[data-slot=media-frame]");
  const button = frameDiv?.ownerDocument.createElement("button");
  if (!frameDiv || !button) throw new Error("No frame");
  frameDiv.append(button);
  fireEvent.mouseDown(button, { button: 0 });
  expect(toolbar.open).toBe(false);
  fireEvent.mouseDown(container.querySelector("img")!, { button: 0 });
  expect(toolbar.open).toBe(true);
});

test("media: a key pressed in a control in the frame's image is the control's, not the editor's", async () => {
  const { container } = await image('<figure><img src="/a.png"><figcaption></figcaption></figure>');
  fireEvent.mouseDown(container.querySelector("img")!, { button: 0 });
  const frameDiv = container.querySelector("[data-slot=media-frame]");
  const input = frameDiv?.ownerDocument.createElement("input");
  if (!frameDiv || !input) throw new Error("No frame");
  frameDiv.append(input);
  fireEvent.keyDown(input, { key: "Backspace", keyCode: 8 });
  expect(view.state.doc.firstChild?.type.name).toBe("image");
});

test("media: hovering the frame's image shows its toolbar, and a size is a share of its column", async () => {
  const win = frame();
  win.matchMedia = ((query: string) => ({ matches: query === "(hover: hover)" })) as typeof win.matchMedia;
  const { container } = render(
    <Editor.Root
      extension={union(defineBasicExtension(), defineImage(), defineImageViews())}
      defaultContent='<figure><img src="/a.png"><figcaption></figcaption></figure>'
    >
      <ImageProbe />
      <Editor.Content />
    </Editor.Root>,
    { container: win.document.body.appendChild(win.document.createElement("div")) },
  );
  await act(async () => {});
  view.posAtCoords = () => null;
  fireEvent.pointerOver(container.querySelector("img")!);
  expect(toolbar.hovered).toBe(true);

  Object.defineProperty(container.querySelector("figure")!, "clientWidth", { value: 700, configurable: true });
  fireEvent.mouseDown(container.querySelector("img")!, { button: 0 });
  act(() => toolbar.setSize(0.5));
  expect(view.state.doc.firstChild!.attrs.width).toBe(350);
});

let menu: UseCodeLanguageMenu;
function Menu() {
  menu = useCodeLanguageMenu({ onPick: () => {} });
  return null;
}

test("code-block: the language menu in the frame opens at its button", async () => {
  const { container } = await renderIn(
    <Editor.Root
      extension={union(defineBasicExtension(), defineCodeBlock(), defineCodeBlockViews())}
      defaultContent='<pre data-language="ts"><code>a</code></pre>'
    >
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  const button = container.querySelector("[data-slot=code-language]");
  if (!button) throw new Error("No language button");
  await act(async () => void fireEvent.click(button));
  expect(menu.open).toBe(true);
  expect(menu.anchor?.contextElement).toBe(button);
});
