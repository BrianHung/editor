import { decorationAttributes, nodeAttributes, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { DOMSerializer } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import { callout } from "../src/callout";
import { checklist } from "../src/checklist";
import { flatList } from "../src/flat-list";
import { inactiveSelection } from "../src/inactive-selection";
import { placeholder } from "../src/placeholder";
import { pageSetup } from "./setup";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  current = undefined;
});

const PARTS = ["callout-icon", "callout-body", "checklist-box", "checklist-text"];

test("every part and decoration takes the classes given its name", () => {
  // a look gives each part and decoration its own classes by name, and the document's HTML keeps none of them
  const looks = union(
    nodeAttributes.of(Object.fromEntries(PARTS.map((part) => [part, { class: `look-${part}` }]))),
    decorationAttributes.of({ placeholder: { class: "look-placeholder" }, "inactive-selection": { class: "look-selection" } }),
  );
  const extension = union(pageSetup(), callout(), checklist(), flatList(), placeholder({ text: "Write" }), inactiveSelection(), looks);
  current = setup(
    extension,
    '<aside data-node="callout"><p>Note</p></aside><div data-node="checklist-item"><div data-slot="checklist-text">Todo</div></div><p></p>',
  );
  const { view, select } = current;
  for (const part of PARTS) expect(view.dom.querySelector(`[data-slot=${part}]`)?.classList.contains(`look-${part}`), part).toBe(true);
  select(view.state.doc.content.size - 1);
  expect(view.dom.querySelector("[data-placeholder]")?.classList.contains("look-placeholder")).toBe(true);
  select(3, 5);
  view.dom.dispatchEvent(new FocusEvent("blur"));
  expect(view.dom.querySelector("[data-inactive-selection]")?.classList.contains("look-selection")).toBe(true);
  const html = document.createElement("div");
  html.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(html.innerHTML).not.toContain("look-");
});
