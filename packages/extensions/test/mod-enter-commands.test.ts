import { basicSetup } from "@editor-components/basic";
import { Command } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import * as checklist from "../src/checklist";
import * as toggleList from "../src/toggle-list";

// docs/api-conventions.md, Keys: "Bind keys to named commands, not to functions", and "What names
// the key to people (a hint, a tooltip, `aria-keyshortcuts`) reads `keysOf(state, command)`, so it
// says the key the host chose." The fold's ⌘Enter (toggle-list/fold.ts:300) and the to-do's
// (checklist/index.ts:104, flat-list/index.ts:108) are bare keymap functions, and the arrow and the
// box hard-code `aria-keyshortcuts="Meta+Enter Control+Enter"` (fold.ts:169, utils/task.ts:84): a host
// can't move them with `.bind`, and what is announced can't follow.

const isNamed = (value: unknown): value is Command.Named => typeof value === "function" && "bind" in value && "keymap" in value;

test.each([
  ["toggle-list", toggleList, `<ul data-node="toggle_list"><li><p>A</p></li></ul>`],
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
