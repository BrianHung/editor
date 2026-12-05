import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { CodeLanguageMenu, defineCodeBlockView } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

const picked: string[] = [];

async function mount() {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineCodeBlockView())} defaultContent='<pre data-language="ts"><code>let a = 1</code></pre>'>
      <Probe />
      <Editor.Content />
      <CodeLanguageMenu.Root onPick={(l) => picked.push(l)}>
        <CodeLanguageMenu.Input />
        <CodeLanguageMenu.List>{(l) => l.label}</CodeLanguageMenu.List>
        <CodeLanguageMenu.Empty>No languages</CodeLanguageMenu.Empty>
      </CodeLanguageMenu.Root>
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

test("the language button opens a searchable menu; Enter picks, and the block takes the language", async () => {
  await mount();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Language: TypeScript" }));
  });
  const input = screen.getByRole("combobox", { name: "Search languages" });
  expect(document.activeElement).toBe(input);
  expect(screen.getByRole("option", { name: "TypeScript" }).getAttribute("aria-selected")).toBe("true");
  await act(async () => {
    fireEvent.change(input, { target: { value: "py" } });
  });
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Python"]);
  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(view.state.doc.firstChild!.attrs.language).toBe("python");
  expect(picked).toEqual(["python"]);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Language: Python" }));
  });
  await act(async () => {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "zzz" } });
  });
  expect(screen.getByRole("status").textContent).toBe("No languages");
  await act(async () => {
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
  });
  expect(screen.queryByRole("combobox")).toBeNull();
});
