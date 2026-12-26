import { createState } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { type BasicSetupOptions, basicSetup } from "../src";

test("nested lists, with code blocks", () => {
  const nodes = Object.keys(createState(basicSetup()).schema.nodes);
  expect(nodes).toEqual(expect.arrayContaining(["paragraph", "heading", "bullet_list", "list_item", "checklist_item", "toggle_list", "code_block"]));
  expect(nodes).not.toContain("list");
});

test("each feature takes its options or false, as one setup", () => {
  const setupWith = basicSetup({ codeBlock: false, heading: { levels: 2 }, flatList: true, blockquote: { trigger: ">" }, placeholder: "Write…" });
  const { view, type } = setup(setupWith, "<p></p>");
  const nodes = Object.keys(view.state.schema.nodes);
  expect(nodes).not.toContain("code_block");
  expect(nodes).toContain("list");
  expect(nodes).not.toContain("bullet_list");
  expect(blockTypesOf(view.state).filter((block) => block.node === "heading")).toHaveLength(2);
  expect(view.dom.getAttribute("aria-placeholder")).toBe("Write…");
  // `> ` is the quote's, so it makes no toggle.
  type("> ");
  expect(view.state.doc.firstChild?.type.name).toBe("blockquote");
});

// Toggle headings offered levels 1 to 4 whatever `heading` was given, so with `{ levels: 3 }` the
// menus made an h4: a feature built on another read its own constants, not the other's options.
test("an item no menu offers makes what the setup left out", () => {
  // each option that removes something, and every block type the menus then offer, run on a line
  const options: BasicSetupOptions[] = [
    { heading: { levels: 3 } },
    { heading: { levels: 1 }, flatList: true },
    { heading: false },
    ...(["list", "collapsibleList", "checklist", "collapsibleHeading", "blockquote", "codeBlock", "horizontalRule"] as const).map((name) => ({
      [name]: false,
    })),
  ];
  for (const given of options) {
    const levels = given.heading === false ? 0 : (given.heading?.levels ?? 4);
    const offered = blockTypesOf(setup(basicSetup(given), "<p>Line</p>").view.state);
    for (const type of offered) {
      const editor = setup(basicSetup(given), "<p>Line</p>");
      const command = type.insert ?? type.turnInto ?? type.command;
      editor.select(2);
      if (command) editor.run(command);
      const { doc } = editor.view.state;
      doc.check();
      doc.descendants((node) => {
        const level = node.type.name === "heading" ? Number(node.attrs.level) : 0;
        expect(level, `${JSON.stringify(given)}: ${type.id}`).toBeLessThanOrEqual(levels);
      });
      editor.destroy();
    }
  }
});

// `[] ` in a list item stayed text: each shortcut changed a line in place, which a list item's
// first line can't be. Each now falls back to its block type's "Turn into".
test("every block shortcut works in every list context", () => {
  // each block shortcut, typed at the start of an empty line in each kind of list, makes its block
  const contexts = {
    bulleted: "<ul><li><p></p></li></ul>",
    numbered: "<ol><li><p></p></li></ol>",
    nested: "<ul><li><p>a</p><ul><li><p></p></li></ul></li></ul>",
    "to-do": '<div data-node="checklist-item"><div data-slot="checklist-text"></div></div>',
    toggle: '<ul data-node="toggle-list"><li><p></p></li></ul>',
  };
  const shortcuts: [typed: string, node: string][] = [
    ["# ", "heading"],
    ["### ", "heading"],
    ["- ", "bullet_list"],
    ["1. ", "ordered_list"],
    ["[] ", "checklist_item"],
    ["[x] ", "checklist_item"],
    ["> ", "toggle_list"],
    ['" ', "blockquote"],
    ["```", "code_block"],
    ["---", "horizontal_rule"],
  ];
  // A marker for the kind of list the line is in already is text: the line is that kind.
  const already = { bulleted: "- ", nested: "- ", numbered: "1. ", "to-do": "[] ", toggle: "> " } as Record<string, string>;
  const failed: string[] = [];
  for (const [context, html] of Object.entries(contexts))
    for (const [typed, node] of shortcuts) {
      if (already[context] === typed) continue;
      const { view, type, select, doc, destroy } = setup(basicSetup(), html);
      let empty = 0;
      view.state.doc.descendants((block, pos) => {
        if (block.isTextblock && !block.content.size) empty = pos + 1;
      });
      select(empty);
      type(typed);
      let made = false;
      view.state.doc.descendants((block) => {
        made ||= block.type.name === node;
      });
      if (!made || view.state.doc.textContent !== (context === "nested" ? "a" : "")) failed.push(`${JSON.stringify(typed)} in a ${context} item: ${doc()}`);
      destroy();
    }
  expect(failed).toEqual([]);
});
