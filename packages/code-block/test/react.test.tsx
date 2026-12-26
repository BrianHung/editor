import { docOf } from "@editor-components/test-utils";
import { phrases } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, type UsePopup, useEditorView, usePopup } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { undo } from "@editor-components/core";
import { type CodeLanguageMenu, codeBlock as codeBlockCommands } from "@editor-components/code-block";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { afterEach, expect, test } from "vitest";
import { CodeBlock, codeBlock } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

let menu: UsePopup<CodeLanguageMenu>;
function Menu() {
  menu = usePopup(codeBlockCommands.languageMenu);
  return null;
}

async function mount(content = '<pre data-language="ts"><code>let a = 1</code></pre>', editable = true) {
  render(
    <Editor.Root extensions={[basicSetup(), codeBlock.views()]} defaultContent={content} mode={editable ? "edit" : "view"}>
      <Probe />
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  await act(async () => {});
}

test("the language button opens, picks and closes the menu", async () => {
  // the language button opens the menu at itself; picking sets the language and closes; close closes
  await mount();
  expect(menu.open).toBe(false);
  const button = screen.getByRole("button", { name: "Language: TypeScript" });
  await act(async () => void fireEvent.click(button));
  expect(menu.open).toBe(true);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(menu.target?.language).toBe("typescript");
  expect(menu.anchor?.contextElement).toBe(button);
  await act(async () => void codeBlockCommands.pickLanguageAt(menu.target!.pos, "python")(view.state, view.dispatch));
  expect(menu.open).toBe(false);
  expect(view.state.doc.firstChild!.attrs.language).toBe("python");

  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Language: Python" })));
  await act(async () => menu.close({ focus: false }));
  expect(menu.open).toBe(false);

  // One the list lacks is offered first.
  await act(async () => void view.dispatch(view.state.tr.setNodeAttribute(0, "language", "zig")));
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Language: zig" })));
  expect(codeBlockCommands.offeredLanguages(codeBlockCommands.languages, menu.target!.language)[0]!.id).toBe("zig");
});

test("a caption renders as figcaption with a placeholder", async () => {
  // a caption is the figure's figcaption, with a placeholder while empty, and the header's toggle goes to it
  await mount('<pre data-language="ts"><code>a</code></pre>');
  expect(document.querySelector("figcaption")).toBeNull();
  await act(async () => void codeBlockCommands.toggleCaptionAt(0)(view.state, view.dispatch));
  const caption = document.querySelector("figure[data-node=code-figure] > figcaption");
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

test("a read-only editor disables the language button", async () => {
  // in a read-only editor the language button is disabled and opens nothing; Copy still works
  await mount(undefined, false);
  const language = screen.getByRole("button", { name: "Language: TypeScript" });
  expect(language.getAttribute("aria-disabled")).toBe("true");
  // jsdom has no layout: a read-only editor asks ProseMirror for the element at a click.
  document.elementFromPoint ??= () => null;
  fireEvent.click(language);
  expect(menu.open).toBe(false);
  expect(screen.getByRole("button", { name: "Copy code" }).getAttribute("aria-disabled")).toBe(null);
});

test("the default header puts language first, then actions", async () => {
  // the default header, outside the code, puts the language first and groups Copy and Wrap after it, as icon buttons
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
      <CodeBlock.LanguageButton className="lang" onClick={() => clicks.push("language")}>
        TS
      </CodeBlock.LanguageButton>
      <CodeBlock.CopyButton onClick={() => clicks.push("copy")}>Copy</CodeBlock.CopyButton>
      <CodeBlock.WrapButton onClick={() => clicks.push("wrap")}>Wrap</CodeBlock.WrapButton>
    </>
  );
}

test("header parts take a button's props, children and phrases", async () => {
  // a header's parts take a button's props, children and translated names, and run handlers given to them
  clicks.length = 0;
  render(
    <Editor.Root
      extensions={[basicSetup(), codeBlock.views({ header: Header }), phrases.of({ "Language: $1": "Langue : $1", "Wrap code": "Retour à la ligne" })]}
      defaultContent='<pre data-language="ts"><code>a</code></pre>'
    >
      <Probe />
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  await act(async () => {});
  const language = screen.getByRole("button", { name: "Langue : TypeScript" });
  expect(language.className).toBe("lang");
  expect(language.textContent).toBe("TS");
  await act(async () => void fireEvent.click(language));
  expect(menu.open).toBe(true);
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Retour à la ligne" })));
  expect(view.state.doc.firstChild!.attrs.wrap).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
  expect(clicks).toEqual(["language", "wrap", "copy"]);
});

test("lineNumbers draws a gutter that follows the lines", async () => {
  // with lineNumbers, a gutter numbers each line, outside the code, and keeps up as lines are added
  render(
    <Editor.Root extensions={[basicSetup(), codeBlock.views({ lineNumbers: true })]} defaultContent={docOf(basicSetup(), ({ doc, pre }) => doc(pre("a\nb")))}>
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

test("the views draw a block without captions", async () => {
  const plain = [doc(), paragraph(), codeBlock({ captions: false })];
  const { container } = render(
    <Editor.Root extensions={plain} defaultContent='<pre data-language="ts"><code>let a = 1</code></pre>'>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(container.querySelector("[data-slot=code-header]")).toBeTruthy();
  expect(codeBlockCommands.toggleCaptionAt(0)(view.state, view.dispatch)).toBe(false);
});
