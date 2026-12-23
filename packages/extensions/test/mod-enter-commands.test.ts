import { basicSetup } from "@editor-components/basic";
import { Command } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import * as checklist from "../src/checklist";
import * as folding from "../src/folding";

// docs/api-conventions.md, Keys: "Bind keys to named commands, not to functions", and "What names
// the key to people (a hint, a tooltip, `aria-keyshortcuts`) reads `keysOf(state, command)`, so it
// says the key the host chose." The fold's ⌘Enter and the to-do's are named commands, and the arrow
// and the box announce the keys they are bound to, so a host moves them with `.keys` and what is
// announced follows.

const isNamed = (value: unknown): value is Command.Named => typeof value === "function" && "keyBinding" in value && "handler" in value;

test.each([
  ["folding", folding, `<ul data-node="toggle_list"><li><p>A</p></li></ul>`],
  ["checklist", checklist, `<div data-node="checklist_item"><div data-slot="checklist-text">a</div></div>`],
] as const)("%s's ⌘Enter is a named command a host can rebind", (_, module, content) => {
  const ed = setup(basicSetup(), content);
  // A feature's commands are its members too (`checklist.toggleChecked`).
  const named = Object.values(module)
    .flatMap((value) => [value, ...(typeof value === "function" ? Object.values(value) : [])])
    .filter(isNamed);
  expect(named.some((command) => Command.keysOf(ed.view.state, command).includes("Mod-Enter"))).toBe(true);
  ed.destroy();
});
