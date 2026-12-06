import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import {
  CodeBlockCopyButton,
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
    <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockViews())} defaultContent={content} editable={editable}>
      <Probe />
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  await act(async () => {});
}

test("a code block has a header with its language and Copy, outside the code", async () => {
  await mount();
  const pre = document.querySelector("pre")!;
  expect(pre.getAttribute("data-language")).toBe("typescript");
  expect(screen.getByRole("button", { name: "Language: TypeScript" })).toBeTruthy();
  expect(pre.querySelector("[data-slot=code-header]")!.getAttribute("contenteditable")).toBe("false");
  expect(pre.querySelector("code")!.textContent).toBe("let a = 1");
  expect(view.state.doc.textContent).toBe("let a = 1");
});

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
});

test("a language the list lacks is offered first", async () => {
  await mount('<pre data-language="zig"><code>const a = 1;</code></pre>');
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: /^Language:/ })));
  expect(menu.languages[0]!.id).toBe("zig");
});

test("in a read-only editor the language button is disabled and opens nothing; Copy still works", async () => {
  await mount(undefined, false);
  const language = screen.getByRole("button", { name: "Language: TypeScript" });
  expect(language.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(language);
  expect(menu.open).toBe(false);
  expect(screen.getByRole("button", { name: "Copy code" }).getAttribute("aria-disabled")).toBe(null);
});

test("the default header puts the language first and groups Copy and Wrap after it, as icon buttons", async () => {
  await mount();
  const header = document.querySelector("[data-slot=code-header]")!;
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

test("a header's parts take a button's props and children, and run handlers given to them", async () => {
  clicks.length = 0;
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockViews({ Header }))} defaultContent='<pre data-language="ts"><code>a</code></pre>'>
      <Probe />
      <Editor.Content />
      <Menu />
    </Editor.Root>,
  );
  await act(async () => {});
  const language = screen.getByRole("button", { name: "Language: TypeScript" });
  expect(language.className).toBe("lang");
  expect(language.textContent).toBe("TS");
  await act(async () => void fireEvent.click(language));
  expect(menu.open).toBe(true);
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Wrap code" })));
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
