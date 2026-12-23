import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import { rewrite } from "./extension";

// What a transaction of the editor's own is recorded as: asked by the mode's guard, which judges
// it as recorded, by a view's dispatch, which applies that in its place, and by `state.apply`,
// which appends what turns it into that.

/** Marks a transaction whose rewrites and corrections ran as it was built, so none runs on it again. */
export const correctedKey = new PluginKey<true>("corrected");

/** Each transaction's rewrite, made once: the guard asks for it before it applies, the corrections after. */
const made = new WeakMap<Transaction, Transaction>();

/** What `tr`, from `state`, is recorded as: its rewrites in turn, or `tr` itself where none applies. */
export function rewritten(tr: Transaction, state: EditorState): Transaction {
  if (tr.getMeta(correctedKey)) return tr;
  let out = made.get(tr);
  if (!out) {
    out = tr;
    for (const each of rewrite.get(state)) out = each(out, state);
    made.set(tr, out);
  }
  return out;
}
