import { basicSetup } from "@editor-components/basic";
import { nodeSpecs, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { autocompleteOf, type CompletionSource, autocompletion, openCompletionWith } from "../src";

const slash: CompletionSource = (ctx) => {
  const t = ctx.trigger("/");
  return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Heading 1" }, { label: "Quote" }] };
};
// An inline atom, as a mention is.
const chip = nodeSpecs.of({
  chip: { group: "inline", inline: true, atom: true, toDOM: () => ["span", { "data-chip": "" }, "Ada"], parseDOM: [{ tag: "span[data-chip]" }] },
});
const settle = () => new Promise((resolve) => setTimeout(resolve));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// A "+" button that opens the menu after a mention: an inline node before the cursor is a word, as
// its `￼` is to `trigger`, so the trigger goes in after a space and its menu opens.
test("openCompletionWith after a mention adds a space", async () => {
  // openCompletionWith after a mention puts a space before the trigger, and its menu opens
  current = setup(union(basicSetup(), chip, autocompletion({ sources: [slash] })), '<p>hi <span data-chip=""></span></p>');
  const { view, run, select } = current;
  select(view.state.doc.content.size - 1);
  expect(view.state.doc.firstChild?.lastChild?.type.name).toBe("chip");
  run(openCompletionWith("/"));
  await settle();
  expect(autocompleteOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["Heading 1", "Quote"]);
});
