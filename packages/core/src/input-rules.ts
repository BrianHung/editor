import { type InputRule, undoInputRule } from "prosemirror-inputrules";
import { deleteBackward } from "./commands";
import { type Extension, type ExtensionContext, Priority, union, withPriority } from "./extension";
import { facets } from "./facet";

/**
 * Backspace right after an input rule fired takes it back (`# ` turned into a heading; Backspace
 * leaves "# "), whichever extension the rule is from, with or without an undo history. One value,
 * so however many extensions add rules, `resolve` keeps it once.
 */
const undoRuleOnBackspace: Extension<never, never> = withPriority(deleteBackward.handler(undoInputRule), Priority.high);

/**
 * Input rules, gathered into the editor's one input-rules plugin, so Backspace (prosemirror-inputrules'
 * `undoInputRule`, at high priority) takes back whichever fired last. Shorthand for
 * `facets.inputRules.of`, with that key.
 */
export function defineInputRule(make: InputRule | InputRule[] | ((ctx: ExtensionContext) => InputRule | InputRule[])): Extension<never, never> {
  return union(facets.inputRules.of(make), undoRuleOnBackspace);
}
