import type { Node, ResolvedPos } from "prosemirror-model";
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

/** The document as lines, each its depth in items, its kind, and its text, the same in either list model. */
function outline(doc: Node): string[] {
  const item = (node: Node) => ["list_item", "list", "checklist_item"].includes(node.type.name);
  const depthOf = ($pos: ResolvedPos) => {
    let depth = 0;
    for (let d = $pos.depth; d > 0; d--) if (item($pos.node(d))) depth++;
    return depth;
  };
  const kinds: Record<string, string> = { bullet_list: "bullet", ordered_list: "ordered", toggle_list: "toggle" };
  const lines: string[] = [];
  doc.descendants((node, pos) => {
    const $pos = doc.resolve(pos);
    if (node.type.name === "horizontal_rule") lines.push(`${depthOf($pos)} divider`);
    if (!node.isTextblock) return !node.isAtom;
    let kind = node.type.name === "heading" ? `h${node.attrs.level}` : node.type.name === "checklist_item" ? "to-do" : node.type.name;
    // An item's first line is the item: a flat list's kind, or the kind of a nested item's list.
    if ($pos.depth > 0 && item($pos.parent) && $pos.index() === 0) {
      const list = $pos.parent.type.name === "list" ? String($pos.parent.attrs.kind).replace("task", "to-do") : kinds[$pos.node(-1).type.name];
      kind = kind === "paragraph" ? `${list}` : `${list} ${kind}`;
    }
    for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === "blockquote") kind = `quote ${kind}`;
    lines.push(`${depthOf($pos) + (node.type.name === "checklist_item" ? 1 : 0)} ${kind} ${node.textContent}`.trim());
    return false;
  });
  return lines;
}

test("shortcuts and Tab do the same in nested and flat lists", () => {
  // each shortcut on a new line, and Tab and Shift+Tab, in each kind of list, give the same outline whichever list model the page has
  const contexts = {
    bulleted: "<ul><li><p>a</p></li><li><p>b</p></li></ul>",
    numbered: "<ol><li><p>a</p></li><li><p>b</p></li></ol>",
    nested: "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>",
    "to-do":
      '<div data-node="checklist-item"><div data-slot="checklist-text">a</div></div><div data-node="checklist-item"><div data-slot="checklist-text">b</div></div>',
    toggle: '<ul data-node="toggle-list"><li><p>a</p></li></ul>',
    "text after a list": "<ul><li><p>a</p></li></ul><p>b</p>",
  };
  const keys = ["# ", "## ", "- ", "1. ", "[] ", "> ", '" ', "```", "---", "Tab", "Shift-Tab", "Tab Shift-Tab"];
  // A marker for the kind of list the line is in already is text, which the models write differently.
  const already: Record<string, string> = { "to-do": "[] " };
  // A nested list's to-do is a block of its own, not an item, so nothing nests under it, and a quote
  // or divider made from it keeps it a to-do. Flat lists' to-dos are items like any other.
  const nestedTodo = new Set(["to-do: Tab", 'to-do: " ', "to-do: ---"]);
  const differ: string[] = [];
  for (const [context, html] of Object.entries(contexts))
    for (const typed of keys) {
      if (already[context] === typed) continue;
      const [nested, flat] = [false, true].map((flatList) => {
        const { view, type, press, select, destroy } = setup(basicSetup({ flatList }), html);
        let end = 0;
        view.state.doc.descendants((block, pos) => {
          if (block.isTextblock) end = pos + 1 + block.content.size;
        });
        select(end);
        if (typed.includes("Tab")) for (const key of typed.split(" ")) press(key);
        else {
          press("Enter");
          type(typed);
        }
        const lines = outline(view.state.doc);
        destroy();
        return lines.join(" | ");
      });
      const name = `${context}: ${typed}`;
      if (nested !== flat && !nestedTodo.has(name)) differ.push(`${name}\n  nested: ${nested}\n  flat:   ${flat}`);
    }
  expect(differ).toEqual([]);
});
