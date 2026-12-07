import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { undo } from "prosemirror-history";
import { afterEach, expect, test, vi } from "vitest";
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

test("a caption keeps its field, and focus, when an edit above moves its block", async () => {
  await mount('<p>x</p><pre data-caption="Note"><code>a</code></pre>');
  const field = screen.getByRole("textbox", { name: "Caption" });
  field.focus();
  await act(async () => void view.dispatch(view.state.tr.insertText("y", 1)));
  expect(screen.getByRole("textbox", { name: "Caption" })).toBe(field);
  expect(document.activeElement).toBe(field);
});

test("a caption typed a key at a time undoes as one step, and a pause longer than history's newGroupDelay starts another, without losing its field", async () => {
  await mount('<pre data-caption=""><code>a</code></pre>');
  const field = screen.getByRole("textbox", { name: "Caption" });
  field.focus();
  const caption = () => view.state.doc.firstChild!.attrs.caption;
  let now = 1_000_000;
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const type = async (value: string, after = 50) => {
    now += after;
    await act(async () => void fireEvent.change(field, { target: { value } }));
  };
  try {
    for (const value of ["N", "No", "Not", "Note"]) await type(value);
    await type("Note 2", 2000);
    expect(caption()).toBe("Note 2");
    expect(screen.getByRole("textbox", { name: "Caption" })).toBe(field);
    expect(document.activeElement).toBe(field);
    // Undone on the state alone: jsdom can't measure the scroll an undo asks for.
    let state = view.state;
    const undone = () => {
      undo(state, (tr) => (state = state.apply(tr)));
      return state.doc.firstChild!.attrs.caption;
    };
    expect(undone()).toBe("Note");
    expect(undone()).toBe("");
  } finally {
    clock.mockRestore();
  }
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
