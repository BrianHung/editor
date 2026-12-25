import { pageSetup } from "./setup";
import { enter, Command } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test, describe } from "vitest";
import { folding } from "../src/folding";
import * as checklist from "../src/checklist";

describe("enter in toggles", () => {
  // The toggle's Enter lives in a `handleKeyDown` prop, so only a keydown reaches it: the named
  // `enter` command (a button, a host's rebinding, `enter.bind`) runs the list's split instead.

  test("`enter` at a toggle heading title's start adds a line", () => {
    // `enter` at the start of a toggle heading's title puts a line above, as the Enter key does
    const ed = setup(pageSetup(), `<div data-node="toggle-heading"><h2>Title</h2><p>body</p></div>`);
    ed.select(2);
    ed.run(enter);
    expect(ed.doc()).toBe('doc(paragraph, toggle_heading(heading("Title"), paragraph("body")))');
    ed.destroy();
  });

  test("`enter` at a folded summary's end starts a toggle", () => {
    // `enter` at the end of a folded toggle's summary starts the next toggle, keeping the body folded
    const ed = setup(pageSetup(), `<ul data-node="toggle-list"><li><p>A</p><p>a body</p></li></ul>`);
    expect(ed.run(folding.toggleAt(1))).toBe(true);
    ed.select(4);
    ed.run(enter);
    expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("A"), paragraph("a body")), list_item(paragraph)))');
    expect(folding.isFolded(ed.view.state, 1)).toBe(true);
    ed.destroy();
  });

  test("`enter` on a folded summary folds the new toggle", () => {
    // `enter` at the end of a folded toggle's summary folds the toggle it starts, as the one it came from
    const ed = setup(pageSetup(), `<ul data-node="toggle-list"><li><p>A</p><p>a body</p></li></ul>`);
    ed.run(folding.toggleAt(1));
    ed.select(4);
    ed.run(enter);
    // The new item comes right after the first, inside the toggle list.
    const second = 1 + ed.view.state.doc.firstChild!.firstChild!.nodeSize;
    expect(folding.isFolded(ed.view.state, second)).toBe(true);
    ed.destroy();
  });

  test("`enter` on a folded flat summary folds the new toggle", () => {
    // `enter` at the end of a folded flat-list toggle's summary folds the toggle it starts
    const ed = setup(pageSetup({ lists: "flat" }), `<ul><li data-list-kind="toggle"><p>A</p><p>a body</p></li></ul>`);
    ed.run(folding.toggleAt(0));
    ed.select(3);
    ed.run(enter);
    const second = ed.view.state.doc.firstChild!.nodeSize;
    expect(ed.doc()).toMatch(/list\(paragraph\("A"\), paragraph\("a body"\)\), list\(paragraph\)/);
    expect(folding.isFolded(ed.view.state, second)).toBe(true);
    ed.destroy();
  });
});

describe("⌘Enter in to-dos and toggles", () => {
  // docs/api-conventions.md, Keys: "Bind keys to named commands, not to functions", and "What names
  // the key to people (a hint, a tooltip, `aria-keyshortcuts`) reads `keysOf(state, command)`, so it
  // says the key the host chose." The fold's ⌘Enter and the to-do's are named commands, and the arrow
  // and the box announce the keys they are bound to, so a host moves them with `.keys` and what is
  // announced follows.

  const isNamed = (value: unknown): value is Command.Named => typeof value === "function" && "keyBinding" in value && "handler" in value;

  test.each([
    ["folding", folding, `<ul data-node="toggle-list"><li><p>A</p></li></ul>`],
    ["checklist", checklist, `<div data-node="checklist-item"><div data-slot="checklist-text">a</div></div>`],
  ] as const)("%s's ⌘Enter is a named command a host can rebind", (_, module, content) => {
    const ed = setup(pageSetup(), content);
    // A feature's commands are its members too (`checklist.toggleChecked`).
    const named = Object.values(module)
      .flatMap((value) => [value, ...(typeof value === "function" ? Object.values(value) : [])])
      .filter(isNamed);
    expect(named.some((command) => Command.keysOf(ed.view.state, command).includes("Mod-Enter"))).toBe(true);
    ed.destroy();
  });
});
