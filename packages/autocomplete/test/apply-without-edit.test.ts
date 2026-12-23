import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { autocompletionOf, type CompletionSource, autocompletion } from "../src";

const settle = () => new Promise((resolve) => setTimeout(resolve));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** An `@` menu whose "Invite…" option opens a dialog of the app's: its apply edits nothing. */
const people: CompletionSource = (ctx) => {
  const at = ctx.trigger("@");
  if (!at) return null;
  return { from: at.from, queryFrom: at.queryFrom, options: [{ label: "Invite someone", apply: () => {} }, { label: "Ada" }] };
};

test("a list that applies nothing hands the next key to typing", async () => {
  // after an option whose apply makes no transaction, the next keystroke is typing again and opens the list
  current = setup(union(basicSetup(), autocompletion({ sources: [people] })));
  const { view, type, press } = current;
  type("@");
  await settle();
  expect(autocompletionOf(view.state)?.highlighted).toBe(0);
  press("Enter");
  await settle();
  expect(autocompletionOf(view.state)).toBeNull();
  // The dialog is dismissed without inviting anyone; the person goes on typing the name.
  type("a");
  await settle();
  // The pick's flag outlived its transaction: this keystroke read as the apply's edit, and no source was asked.
  expect(autocompletionOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["Ada"]);
});
