import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { defineMentions } from "../src";
import { defineMentionViews } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("MentionView shows the prefix and label, its state as data-*, and data-selected while selected", async () => {
  render(
    <Editor.Root
      extension={union(defineBasicExtension(), defineMentions(), defineMentionViews())}
      defaultContent='<p>hi <span data-mention data-kind="person" data-id="u1">@Ada</span></p>'
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const chip = document.querySelector("[data-mention]")!;
  expect(chip.textContent).toBe("@Ada");
  expect(chip.querySelector("[data-mention-prefix]")?.textContent).toBe("@");
  expect(chip.getAttribute("data-kind")).toBe("person");
  expect(chip.getAttribute("data-id")).toBe("u1");
  expect(chip.getAttribute("contenteditable")).toBe("false");
  expect(chip.hasAttribute("data-selected")).toBe(false);

  await act(async () => view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 4))));
  expect(chip.hasAttribute("data-selected")).toBe(true);
});

test("a date mention shows its day relative to today, in the locale, and changes at midnight", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date(2026, 11, 9, 23, 59, 30));
  try {
    render(
      <Editor.Root
        extension={union(defineBasicExtension(), defineMentions(), defineMentionViews({ locale: "en-US" }))}
        defaultContent='<p><span data-mention data-kind="date" data-id="2026-12-10" data-date="2026-12-10">@December 10, 2026</span> <span data-mention data-kind="date" data-id="2026-12-25" data-date="2026-12-25">@December 25, 2026</span></p>'
      >
        <Editor.Content />
      </Editor.Root>,
    );
    await act(async () => {});
    const [first, second] = [...document.querySelectorAll("[data-mention]")];
    expect(first?.textContent).toBe("@Tomorrow");
    expect(first?.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-10");
    expect(second?.textContent).toBe("@Dec 25");
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(first?.textContent).toBe("@Today");
  } finally {
    vi.useRealTimers();
  }
});
