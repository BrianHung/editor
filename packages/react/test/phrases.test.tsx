// @vitest-environment jsdom
import { Compartment, phrases, union, StateEffect } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView, usePhrase } from "../src";

afterEach(cleanup);

const language = Compartment.define("language");
const german = phrases.of({ Contents: "Inhalt", Done: "Erledigt", "Viewing only": "Nur lesen", Send: "Senden" });

let swap: (to: ReturnType<typeof phrases.of>) => void;
function Send() {
  const view = useEditorView();
  if (view) swap = (to) => view.dispatch(StateEffect.add(view.state.tr, language.reconfigure(to)));
  return <button type="button">{usePhrase()("Send")}</button>;
}

test("one translation names the DOM, the views and the parts", async () => {
  // one translation names the editor's own DOM, from toDOM and node views to widgets, and its React parts
  render(
    <Editor.Root
      extension={union(basicSetup(), language.of(german))}
      mode="view"
      defaultContent='<div data-node="checklist-item" data-checked="false"><div>milk</div></div><ul data-node="toggle-list"><li><p>more</p></li></ul>'
    >
      <Editor.Content />
      <Send />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(document.querySelector("[data-slot=checklist-box]")?.getAttribute("aria-label")).toBe("Erledigt");
  expect(document.querySelector("[data-slot=toggle-button]")?.getAttribute("aria-label")).toBe("Inhalt");
  expect(screen.getByRole("textbox").getAttribute("aria-description")).toBe("Nur lesen");
  expect(screen.getByRole("button", { name: "Senden" })).toBeTruthy();
  // Another language while the editor runs: the parts that read it say it at once.
  await act(async () => swap(phrases.of({ Send: "Envoyer" })));
  expect(screen.getByRole("button", { name: "Envoyer" })).toBeTruthy();
  expect(screen.getByRole("textbox").getAttribute("aria-description")).toBe("Viewing only");
});

test("outside an editor, a phrase is its English", () => {
  render(<Count />);
  expect(screen.getByText("3 of 12")).toBeTruthy();
});

function Count() {
  return <span>{usePhrase()("$1 of $2", 3, 12)}</span>;
}
