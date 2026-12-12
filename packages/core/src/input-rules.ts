import { type InputRule, undoInputRule } from "prosemirror-inputrules";
import { deleteBackward } from "./commands";
import { type Extension, type ExtensionContext, Priority, union, withPriority } from "./extension";
import { facets } from "./facet";

/** Backspace right after an input rule takes it back. */
const undoRuleOnBackspace: Extension<never, never> = withPriority(deleteBackward.handler(undoInputRule), Priority.high);

/** Input rules, in the editor's one input-rules plugin, undone by Backspace: `facets.inputRules.of`. */
export function defineInputRule(make: InputRule | InputRule[] | ((ctx: ExtensionContext) => InputRule | InputRule[])): Extension<never, never> {
  return union(facets.inputRules.of(make), undoRuleOnBackspace);
}
