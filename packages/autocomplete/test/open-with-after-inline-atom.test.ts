import { defineBasicExtension } from "@editor-components/basic";
import { defineNodes, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { autocompleteOf, type CompletionSource, defineAutocomplete, openCompletionWith } from "../src";

const slash: CompletionSource = (ctx) => {
  const t = ctx.trigger("/");
  return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Heading 1" }, { label: "Quote" }] };
};
// An inline atom, as a mention is.
const chip = defineNodes({ chip: { group: "inline", inline: true, atom: true, toDOM: () => ["span", { "data-chip": "" }, "Ada"], parseDOM: [{ tag: "span[data-chip]" }] } });
const settle = () => new Promise((resolve) => setTimeout(resolve));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// commands.ts:27-28 puts a space before the trigger only when the text right before the cursor is a
// non-space character; after an inline node (a mention) `nodeBefore.text` is undefined, so `/` goes
// in with no space, and `trigger` (context.ts:74) refuses a trigger after `￼`. A "+" button that
// opens the menu after a mention inserts a stray `/` and opens nothing.
test("openCompletionWith after a mention puts a space before the trigger, and its menu opens", async () => {
  current = setup(union(defineBasicExtension(), chip, defineAutocomplete({ sources: [slash] })), '<p>hi <span data-chip=""></span></p>');
  const { view, run, select } = current;
  select(view.state.doc.content.size - 1);
  expect(view.state.doc.firstChild?.lastChild?.type.name).toBe("chip");
  run(openCompletionWith("/"));
  await settle();
  // Observed: null, and the text is "hi ￼/" with no space.
  expect(autocompleteOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["Heading 1", "Quote"]);
});
