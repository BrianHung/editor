import { type InputRule, undoInputRule } from "prosemirror-inputrules";
import { deleteBackward } from "./commands";
import { defineFacet, type Extension, type ExtensionContext, Priority, withPriority } from "./facet";

/** Input rules, gathered into the editor's one input-rules plugin. Backspace right after a rule undoes it. */
export const inputRules = defineFacet<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
  name: "inputRules",
  enables: withPriority(deleteBackward.handler(undoInputRule), Priority.high),
});

/** Input rules, or a function making them from the editor's context. */
export const defineInputRule = (rules: InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])): Extension =>
  inputRules.of(rules);
