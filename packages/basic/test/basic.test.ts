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
