import { type Command, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { contentAttributes } from "./view-attributes";
import { Compartment, plugin } from "./extension";
import { Facet, type Extension } from "./facet";
import { isHistoryTransaction, isRemoteTransaction } from "./origin";
import { ViewPlugin } from "./view";
import { addEffects, effectValues, StateEffect, skipHistory } from "./transaction";

// What a transaction says to the mode's guard: let through, and not as a suggestion.

/** Lets a local change through in any mode. */
const allowed = StateEffect.define<true>({ name: "allowed" });

/**
 * Let `tr` through the mode's guard in every mode, `"comment"` and `"view"` too. It is still the
 * person's edit: the suggest mode records it as a suggestion unless it is also marked `markDirect`.
 * Returns `tr`.
 */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/** Whether `tr` is marked with `allowDocChange`. */
export const isAllowedDocChange = (tr: Transaction): boolean => effectValues(tr, allowed).length > 0;

/** Marks a change that goes in as it is, never as a suggestion. */
const direct = StateEffect.define<true>({ name: "direct" });

/**
 * Mark `tr` as an edit that can't be a suggestion: the suggest mode and `proposeEdit` let it in as
 * it is (a move to another page, whose rejected deletion would leave the blocks in both places).
 * It passes the mode's guard only with `allowDocChange` too. Returns `tr`.
 */
export function markDirect(tr: Transaction): Transaction {
  return addEffects(tr, direct.of(true));
}

/** @internal Whether `tr` is marked with `markDirect`. */
export const isDirectEdit = (tr: Transaction): boolean => effectValues(tr, direct).length > 0;

/**
 * Mark `tr` as the app's own bookkeeping (an upload's source going in, a link's title): every mode
 * lets it through (`allowDocChange`), none records it as a suggestion (`markDirect`), and no undo
 * takes it back (`skipHistory`). Returns `tr`.
 */
export const markBookkeeping = (tr: Transaction): Transaction => skipHistory(markDirect(allowDocChange(tr)));

/**
 * What a person may do with the document: `"edit"` it, `"suggest"` changes to it, `"comment"` on
 * it, or `"view"` it.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

/** Whether `mode` lets the person change the document (directly or as suggestions). */
export const canEditIn = (mode: EditorMode): boolean => mode === "edit" || mode === "suggest";

/**
 * Whether the mode of `state` lets `tr` through: every change in the edit mode; in the suggest
 * mode, a change recorded as suggestions (`suggestions` marks its record `allowDocChange`) and none
 * of the person's own as made, which a dispatch applies as recorded (`correctTransaction`); in the
 * others, no change of the document or its stored marks. Another peer's change and an undo or redo
 * always pass: a history's command refuses to run outside an editable mode, and a binding's undo
 * has written the shared document before it is applied, so refusing it then would only part the
 * editor from it. Asked of every transaction, in `state.apply` as in a view: what a plugin appends
 * is asked too, so a plugin that appends to an edit the mode lets through marks its own
 * `allowDocChange` (block ids, a trailing paragraph).
 */
function allows(state: EditorState, tr: Transaction): boolean {
  const mode = modeOf(state);
  if (mode === "edit" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state)) return true;
  return mode === "suggest" ? !tr.docChanged : !tr.docChanged && !tr.storedMarksSet;
}

/**
 * @internal Whether the mode of `state` refuses `tr` outright: in a mode that can't change the
 * document, a change the guard won't let through. A key binding whose change it refuses doesn't
 * apply there, so the key does what it does in any read-only text (Tab leaves it).
 */
export const refusesEdit = (state: EditorState, tr: Transaction): boolean => !canEditIn(modeOf(state)) && !allows(state, tr);

/**
 * The text while the mode can't edit. What the browser changed in it without a `beforeinput` (a
 * text expander's or a grammar tool's `execCommand`, some IMEs) is put back as the `input` that
 * follows arrives: the view reads the change and the guard refuses it, but nothing would draw the
 * text again over it. And its controls (a to-do's box) say they are read-only, as the text does:
 * `aria-readonly` on the text doesn't reach them.
 */
class ReadOnlyText {
  private readonly observer: MutationObserver | null;
  private watching = false;

  constructor(private readonly view: EditorView) {
    const Observer = view.dom.ownerDocument.defaultView?.MutationObserver;
    // Delivered records are what the binding drew: only those still pending at an `input` are the browser's.
    this.observer = Observer ? new Observer(() => {}) : null;
    this.update();
  }

  update() {
    const watch = !canEditIn(modeOf(this.view.state));
    // Each update, as the binding may have drawn a box again.
    if (watch || this.watching)
      for (const box of this.view.dom.querySelectorAll("[role=checkbox]")) {
        if (watch) box.setAttribute("aria-readonly", "true");
        else box.removeAttribute("aria-readonly");
      }
    if (!this.observer || watch === this.watching) return;
    this.watching = watch;
    if (watch) this.observer.observe(this.view.dom, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
    else this.observer.disconnect();
  }

  /** Undo what the browser did since the last records were delivered, newest first. */
  putBack() {
    const records = this.observer?.takeRecords() ?? [];
    for (const record of records.reverse()) {
      if (record.type === "characterData") record.target.nodeValue = record.oldValue;
      else if (record.type === "childList") {
        for (const node of record.addedNodes) if (node.parentNode === record.target) record.target.removeChild(node);
        const before = record.nextSibling?.parentNode === record.target ? record.nextSibling : null;
        for (const node of record.removedNodes) record.target.insertBefore(node, before);
      }
    }
    this.observer?.takeRecords();
  }

  destroy() {
    this.observer?.disconnect();
  }
}

const readOnlyText = ViewPlugin.define((view) => new ReadOnlyText(view), { name: "readOnlyText" });

/**
 * The filter that keeps each mode's changes, and the view's ARIA attributes. The view stays
 * editable in every mode: the caret, keyboard selection and every binding that leaves the document
 * alone (Alt+F10, Escape, the arrows) need it. What the
 * browser would type or delete itself is refused before it does, the rest by the filter, and what
 * it changed with no `beforeinput` is put back (`ReadOnlyText`).
 */
const guard = new Plugin({
  filterTransaction: (tr, state) => allows(state, tr),
  view: readOnlyText.view,
  props: {
    handleDOMEvents: {
      beforeinput: (view, event) => {
        if (canEditIn(modeOf(view.state))) return false;
        event.preventDefault();
        return true;
      },
      input: (view) => {
        if (!canEditIn(modeOf(view.state))) readOnlyText.get(view)?.putBack();
        return false;
      },
    },
  },
});

/** The view's ARIA attributes for the mode. */
const modeAttributes = contentAttributes.of((state) => {
  const mode = modeOf(state);
  // No on-screen keyboard and no spelling marks for text the person can't change.
  return canEditIn(mode) ? { "data-mode": mode } : { "data-mode": mode, "aria-readonly": "true", inputmode: "none", spellcheck: "false" };
});

/** The mode; the first by priority wins, and with none it is `"edit"`. */
const modeFacet = Facet.define<EditorMode, EditorMode>({
  combine: (modes) => modes[0] ?? "edit",
  enables: [plugin.of(guard), modeAttributes],
  name: "mode",
});

/** Holds the mode, so `mode.set` reconfigures it while the editor runs. */
const modeCompartment = Compartment.define("mode");

export interface ModeOptions {
  /** What the person may do. Default `"edit"`. */
  mode?: EditorMode | undefined;
}

/** The editor's mode, `"edit"` by default, which `mode.set` switches while it runs. */
export function mode({ mode: editorMode = "edit" }: ModeOptions = {}): Extension {
  return modeCompartment.of(modeFacet.of(editorMode));
}

/** Switch to another mode, in a transaction that isn't an edit. Fails when the editor is in `mode`, or has no `mode`. */
const setMode =
  (mode: EditorMode): Command =>
  (state, dispatch) => {
    if (modeOf(state) === mode || !modeCompartment.get(state)) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, modeCompartment.reconfigure(modeFacet.of(mode)))));
    return true;
  };

/** The mode of `state`: `"edit"` unless `mode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return modeFacet.get(state);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));

// What a transaction says to the mode's guard: `mode.allowDocChange(tr)`.
mode.allowDocChange = allowDocChange;
mode.markDirect = markDirect;
mode.markBookkeeping = markBookkeeping;
/** Whether the person can change the document in `state`'s mode, directly or as suggestions: `mode.isEditable(state)`. */
mode.isEditable = isEditable;
/** Switch to another mode: `mode.set("view")`. */
mode.set = setMode;
