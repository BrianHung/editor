import { type InputRule, undoInputRule } from "prosemirror-inputrules";
import { deleteBackward } from "./commands";
import { Facet, type ExtensionContext, Prec } from "./facet";

/** Input rules, gathered into the editor's one input-rules plugin. Backspace right after a rule undoes it. */
export const inputRule = Facet.define<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
  name: "inputRule",
  enables: Prec.high(deleteBackward.handlers.of(undoInputRule)),
});
