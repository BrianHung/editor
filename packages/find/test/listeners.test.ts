import { createState, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { basicSetup } from "@editor-components/basic";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { find, findOf } from "../src";

const press = (view: EditorView, key: string, ctrlKey = false) =>
  view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, ctrlKey, cancelable: true })));

test("find's listeners hear why it opens and what it looks for, and cancel keeps it", () => {
  const heard: string[] = [];
  let refuse = false;
  const state = createState(
    union(
      basicSetup(),
      find({
        onOpenChange: (open, details) => {
          heard.push(`open ${open} ${details.reason}`);
          if (refuse) details.cancel();
        },
        onQueryChange: (query, details) => void heard.push(`query ${query} ${details.reason}`),
      }),
    ),
    { content: "<p>one two one</p>" },
  );
  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction });
  press(view, "f", true);
  find.setQuery("one", undefined, { reason: "input" })(view.state, view.dispatch);
  refuse = true;
  press(view, "Escape");
  expect(findOf(view.state)).toMatchObject({ open: true, query: "one" });
  expect(heard).toEqual(["open true keyboard", "query one input", "open false keyboard"]);
  view.destroy();
});
