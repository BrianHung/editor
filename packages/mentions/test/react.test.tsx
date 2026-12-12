import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { defineMentions } from "../src";
import { defineDateMentions } from "../src/dates";
import { defineDateMentionViews, defineMentionViews, useDatePicker } from "../src/react";
import { useToday } from "../src/react/use-today";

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
      defaultContent='<p>hi <span data-node="mention" data-kind="person" data-id="u1">@Ada</span></p>'
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const chip = document.querySelector("[data-node=mention]")!;
  expect(chip.textContent).toBe("@Ada");
  expect(chip.querySelector("[data-slot=mention-prefix]")?.textContent).toBe("@");
  expect(chip.getAttribute("data-kind")).toBe("person");
  expect(chip.getAttribute("data-id")).toBe("u1");
  expect(chip.getAttribute("contenteditable")).toBe("false");
  expect(chip.hasAttribute("data-selected")).toBe(false);

  await act(async () => view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 4))));
  expect(chip.hasAttribute("data-selected")).toBe(true);
});

test("a page mention with no label yet shows its url, as its HTML and plain text do", async () => {
  render(
    <Editor.Root
      extension={union(defineBasicExtension(), defineMentions(), defineMentionViews())}
      defaultContent='<p><span data-node="mention" data-kind="page" data-id="p1" data-url="https://example.com/plan"></span></p>'
    >
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(document.querySelector("[data-node=mention] [data-slot=mention-label]")?.textContent).toBe("https://example.com/plan");
});

test("a date mention shows its day relative to today, in the locale, and changes at midnight", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date(2026, 11, 9, 23, 59, 30));
  try {
    render(
      <Editor.Root
        extension={union(defineBasicExtension(), defineMentions(), defineDateMentions({ locale: "en-US" }), defineDateMentionViews())}
        defaultContent='<p><span data-node="mention" data-kind="date" data-id="2026-12-10" data-date="2026-12-10">@December 10, 2026</span> <span data-node="mention" data-kind="date" data-id="2026-12-25" data-date="2026-12-25">@December 25, 2026</span></p>'
      >
        <Editor.Content />
      </Editor.Root>,
    );
    await act(async () => {});
    const [first, second] = [...document.querySelectorAll("[data-node=mention]")];
    expect(first?.textContent).toBe("@Tomorrow");
    expect(first?.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-10");
    expect(second?.textContent).toBe("@Dec 25");
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(first?.textContent).toBe("@Today");
    // A date opens a dialog, and says whether it is open.
    expect(first?.getAttribute("role")).toBe("button");
    expect(first?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(first?.getAttribute("aria-expanded")).toBe("false");
  } finally {
    vi.useRealTimers();
  }
});

test("without date mentions, MentionView shows a date as written out, and it opens nothing", async () => {
  render(
    <Editor.Root
      extension={union(defineBasicExtension(), defineMentions(), defineMentionViews())}
      defaultContent='<p><span data-node="mention" data-kind="date" data-id="2026-12-25" data-date="2026-12-25">@December 25, 2026</span></p>'
    >
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  const chip = document.querySelector("[data-node=mention]")!;
  expect(chip.textContent).toBe("@December 25, 2026");
  expect(chip.querySelector("time")).toBeNull();
  expect(chip.hasAttribute("role")).toBe(false);
});

function Picker() {
  useDatePicker();
  return null;
}

function Today() {
  return <>{useToday() ?? "unknown"}</>;
}

test("useDatePicker needs defineDateMentions", () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() =>
    render(
      <Editor.Root extension={defineBasicExtension()}>
        <Picker />
      </Editor.Root>,
    ),
  ).toThrow("useDatePicker needs defineDateMentions()");
  quiet.mockRestore();
});

test("useToday is null on the server, so a date drawn there matches what hydration draws", () => {
  expect(renderToString(<Today />)).toBe("unknown");
});
