import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { undo } from "prosemirror-history";
import { defineCodeBlock, toggleCodeCaptionAt } from "@editor-components/code-block";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { afterEach, expect, test } from "vitest";
import {
  CodeBlockCopyButton,
  CodeBlockLabels,
  defaultCodeBlockLabels,
  CodeBlockLanguageButton,
  CodeBlockWrapButton,
  defineCodeBlockViews,
  type UseCodeLanguageMenu,
  useCodeLanguageMenu,
} from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

const picked: string[] = [];
let menu: UseCodeLanguageMenu;
function Menu() {
  menu = useCodeLanguageMenu({ onPick: (l) => picked.push(l) });
  return null;
}

async function mount(content = '<pre data-language="ts"><code>let a = 1</code></pre>', editable = true) {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockViews())} defaultContent={content} mode={editable ? "edit" : "view"}>
      <Probe />
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  await act(async () => {});
}

test("the language button opens the menu at itself; pick sets the language and hears it; close closes", async () => {
  await mount();
  expect(menu.open).toBe(false);
  const button = screen.getByRole("button", { name: "Language: TypeScript" });
  await act(async () => void fireEvent.click(button));
  expect(menu.open).toBe(true);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(menu.language).toBe("typescript");
  expect(menu.anchor?.contextElement).toBe(button);
  await act(async () => menu.pick("python"));
  expect(menu.open).toBe(false);
  expect(view.state.doc.firstChild!.attrs.language).toBe("python");
  expect(picked).toEqual(["python"]);

  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Language: Python" })));
  await act(async () => menu.close(false));
  expect(menu.open).toBe(false);

  // One the list lacks is offered first.
  await act(async () => void view.dispatch(view.state.tr.setNodeAttribute(0, "language", "zig")));
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Language: zig" })));
  expect(menu.languages[0]!.id).toBe("zig");
});

test("a caption is the figure's figcaption, with a placeholder while empty, and the header's toggle goes to it", async () => {
  await mount('<pre data-language="ts"><code>a</code></pre>');
  expect(document.querySelector("figcaption")).toBeNull();
  await act(async () => void toggleCodeCaptionAt(0)(view.state, view.dispatch));
  const caption = document.querySelector("figure[data-node=code_figure] > figcaption");
  expect(caption?.getAttribute("data-placeholder")).toBe("Write a caption…");
  // Its text is editable in place: the figcaption is the node's content, not a leaf.
  expect(caption?.getAttribute("contenteditable")).not.toBe("false");
  expect(view.domAtPos(view.state.selection.from).node.parentElement?.closest("figcaption") ?? view.domAtPos(view.state.selection.from).node).toBe(caption);
  expect(view.state.selection.$from.parent.type.name).toBe("code_caption");
  await act(async () => void view.dispatch(view.state.tr.insertText("Note")));
  expect(document.querySelector("figcaption")?.textContent).toBe("Note");
  expect(document.querySelector("figcaption")?.hasAttribute("data-placeholder")).toBe(false);
  // Its words are the document's: they undo as any text does.
  let state = view.state;
  undo(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.textContent).toBe("a");
});

test("in a read-only editor the language button is disabled and opens nothing; Copy still works", async () => {
  await mount(undefined, false);
  const language = screen.getByRole("button", { name: "Language: TypeScript" });
  expect(language.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(language);
  expect(menu.open).toBe(false);
  expect(screen.getByRole("button", { name: "Copy code" }).getAttribute("aria-disabled")).toBe(null);
});

test("the default header, outside the code, puts the language first and groups Copy and Wrap after it, as icon buttons", async () => {
  await mount();
  expect(document.querySelector("pre code")!.textContent).toBe("let a = 1");
  const header = document.querySelector("[data-slot=code-header]")!;
  expect(header.getAttribute("contenteditable")).toBe("false");
  expect(header.firstElementChild!.getAttribute("data-slot")).toBe("code-language");
  const actions = header.querySelector("[data-slot=code-actions]")!;
  expect([...actions.children].map((b) => b.getAttribute("aria-label"))).toEqual(["Copy code", "Wrap code"]);
  expect(actions.querySelectorAll("svg[aria-hidden]").length).toBe(2);
  const wrap = screen.getByRole("button", { name: "Wrap code" });
  expect(wrap.getAttribute("aria-pressed")).toBe("false");
  await act(async () => void fireEvent.click(wrap));
  expect(view.state.doc.firstChild!.attrs.wrap).toBe(true);
  expect(wrap.getAttribute("aria-pressed")).toBe("true");
});

const clicks: string[] = [];
function Header() {
  return (
    <>
      <CodeBlockLanguageButton className="lang" onClick={() => clicks.push("language")}>
        TS
      </CodeBlockLanguageButton>
      <CodeBlockCopyButton onClick={() => clicks.push("copy")}>Copy</CodeBlockCopyButton>
      <CodeBlockWrapButton onClick={() => clicks.push("wrap")}>Wrap</CodeBlockWrapButton>
    </>
  );
}

test("a header's parts take a button's props, children and labels, and run handlers given to them", async () => {
  clicks.length = 0;
  render(
    <CodeBlockLabels.Provider value={{ ...defaultCodeBlockLabels, language: "Langue", wrap: "Retour à la ligne" }}>
      <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockViews({ Header }))} defaultContent='<pre data-language="ts"><code>a</code></pre>'>
        <Probe />
        <Editor.Content />
        <Menu />
      </Editor.Root>
    </CodeBlockLabels.Provider>,
  );
  await act(async () => {});
  const language = screen.getByRole("button", { name: "Langue: TypeScript" });
  expect(language.className).toBe("lang");
  expect(language.textContent).toBe("TS");
  await act(async () => void fireEvent.click(language));
  expect(menu.open).toBe(true);
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retour à la ligne" })));
  expect(view.state.doc.firstChild!.attrs.wrap).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
  expect(clicks).toEqual(["language", "wrap", "copy"]);
});

test("with lineNumbers, a gutter numbers each line, outside the code, and keeps up as lines are added", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockViews({ lineNumbers: true }))} defaultContent={"<pre><code>a\nb</code></pre>"}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const gutter = () => document.querySelector("pre[data-line-numbers] > [data-slot=code-gutter]")!;
  expect(gutter().textContent).toBe("1\n2");
  expect(gutter().getAttribute("aria-hidden")).toBe("true");
  await act(async () => void view.dispatch(view.state.tr.insertText("\nc", view.state.doc.content.size - 1)));
  expect(gutter().textContent).toBe("1\n2\n3");
  expect(view.state.doc.textContent).toBe("a\nb\nc");
});

test("the views draw a block in an editor whose code blocks have no captions", async () => {
  const plain = union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ captions: false }), defineCodeBlockViews());
  const { container } = render(
    <Editor.Root extension={plain} defaultContent='<pre data-language="ts"><code>let a = 1</code></pre>'>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(container.querySelector("[data-slot=code-header]")).toBeTruthy();
  expect(toggleCodeCaptionAt(0)(view.state, view.dispatch)).toBe(false);
});
