import {
  type Command,
  StateEffect,
  type Extension,
  effectListener,
  plugin,
  ViewPlugin,
  Prec,
  type Reader,
  changedMapping,
  decorationAttributesOf,
  setAttributes,
  skipHistory,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView, type DecorationAttrs } from "prosemirror-view";
import { samePeople } from "./internal";
import { historyTransaction, remoteTransaction } from "@editor-components/core/binding";

/** Who a collaborator is, as their caret shows it. */
export interface CollaboratorIdentity {
  /** Stable for as long as they are here: a client, peer or connection id. */
  id: string;
  /** The name on their caret. */
  name: string;
  /** Their caret's and selection's color: any CSS color. */
  color: string;
}

/** `user` as a collaborator with id `id`, named `User <label>` and drawn orange when it says nothing. */
export const identify = (
  id: string,
  user: { name?: string | undefined; color?: string | undefined } | undefined,
  label = id.slice(0, 6),
): CollaboratorIdentity => ({
  id,
  name: user?.name ?? `User ${label}`,
  color: user?.color ?? "#ffa500",
});

/**
 * Another person's caret: an `aria-hidden` line in their color with their name, the label getting
 * `data-idle` while they are idle. The caret and its label take the attributes the editor's
 * `decorationAttributes` give `"collaborator-caret"` and `"collaborator-label"`.
 */
function createCaret(
  { id, name, color }: CollaboratorIdentity,
  { idle = false, ownerDocument, state }: { idle?: boolean | undefined; ownerDocument: Document; state?: EditorState | undefined },
): HTMLElement {
  const caret = ownerDocument.createElement("span");
  caret.setAttribute("data-slot", "collaborator-caret");
  caret.setAttribute("data-collaborator", id);
  caret.setAttribute("aria-hidden", "true");
  caret.style.setProperty("--editor-collab-color", color);
  // Drawn over the text, never part of it: a press reaches the text, and the line never breaks a word.
  caret.style.pointerEvents = "none";
  caret.style.wordBreak = "normal";
  if (idle) caret.setAttribute("data-idle", "");
  const label = ownerDocument.createElement("span");
  label.setAttribute("data-slot", "collaborator-label");
  label.style.whiteSpace = "nowrap";
  label.style.userSelect = "none";
  label.textContent = name;
  if (state) {
    setAttributes(caret, decorationAttributesOf(state, "collaborator-caret"));
    setAttributes(label, decorationAttributesOf(state, "collaborator-label"));
  }
  // Word joiners keep the caret on the line of the text beside it.
  caret.append("⁠", label, "⁠");
  return caret;
}

/** The attributes of another person's selection: `data-collaborator-selection`, in their color, with those `"collaborator-selection"` is given in `state`. */
export function selectionAttrs({ id, color }: CollaboratorIdentity, state?: EditorState | undefined): DecorationAttrs {
  const own = { "data-collaborator-selection": "", "data-collaborator": id, style: `--editor-collab-color: ${color}` };
  return state ? decorationAttributesOf(state, "collaborator-selection", own) : own;
}

/** How long a collaborator who hasn't moved keeps their name shown, by default. */
export const DEFAULT_IDLE_AFTER = 3000;

/** When each collaborator last moved, and the `data-idle` it puts on their carets `idleAfter` ms after it. */
export class Activity {
  readonly #since = new Map<string, number>();
  readonly #timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** The carets drawn for each person, so a change of theirs needs no search of the editor. */
  readonly #carets = new Map<string, Set<HTMLElement>>();
  #views = 0;

  constructor(readonly idleAfter: number = DEFAULT_IDLE_AFTER) {}

  /** An editor uses it. The function returned lets go; when the last editor has, every timer stops. */
  attach(): () => void {
    this.#views++;
    let attached = true;
    return () => {
      if (!attached) return;
      attached = false;
      if (--this.#views) return;
      for (const timer of this.#timers.values()) clearTimeout(timer);
      this.#timers.clear();
      this.#carets.clear();
    };
  }

  /** A caret for them (`createCaret`) in `ownerDocument`, drawn as `state` draws carets, idle as they are now, which follows their activity from here on. */
  caret(identity: CollaboratorIdentity, ownerDocument: Document, state?: EditorState | undefined): HTMLElement {
    const caret = createCaret(identity, { idle: this.isIdle(identity.id), ownerDocument, state });
    this.hold(caret);
    return caret;
  }

  /** Have a caret drawn elsewhere (by `createCaret`) follow its person's activity. */
  hold(caret: HTMLElement) {
    const id = caret.getAttribute("data-collaborator");
    if (id === null) return;
    let carets = this.#carets.get(id);
    if (!carets) this.#carets.set(id, (carets = new Set()));
    carets.add(caret);
    const idle = this.isIdle(id);
    caret.toggleAttribute("data-idle", idle);
    // Their name is shown with no timer to hide it when every editor let go since they moved.
    const since = this.#since.get(id);
    if (!idle && since !== undefined && !this.#timers.has(id)) this.#hideAfter(id, since + this.idleAfter - Date.now());
  }

  /** They moved: show their name, and hide it `idleAfter` ms from now. */
  touch(id: string) {
    this.#since.set(id, Date.now());
    this.#mark(id, false);
    this.#hideAfter(id, this.idleAfter);
  }

  #hideAfter(id: string, ms: number) {
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => {
        this.#timers.delete(id);
        this.#mark(id, true);
      }, ms),
    );
  }

  /** They are here: someone not seen before has just arrived, so they count as moving. */
  seen(id: string) {
    if (!this.#since.has(id)) this.touch(id);
  }

  /** Whether their name is hidden. */
  isIdle(id: string): boolean {
    const since = this.#since.get(id);
    return since !== undefined && Date.now() - since >= this.idleAfter;
  }

  /** Someone left. */
  forget(id: string) {
    this.#since.delete(id);
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.#carets.delete(id);
  }

  #mark(id: string, idle: boolean) {
    const carets = this.#carets.get(id);
    if (!carets) return;
    // A caret the editor has drawn again since is let go.
    for (const caret of carets) {
      if (caret.isConnected) caret.toggleAttribute("data-idle", idle);
      else carets.delete(caret);
    }
  }
}

/**
 * Another person in the document. `anchor` and `head` are positions in this editor's document,
 * resolved by the app or an adapter; without them they are here, but their cursor isn't in this
 * document (their editor isn't focused).
 */
export interface Collaborator extends CollaboratorIdentity {
  anchor?: number | undefined;
  head?: number | undefined;
}

/** Options for `collaborationCursors`. */
export interface CollaborationCursorsOptions {
  /** The people here when the editor starts. Later, `setCollaborators` replaces them. */
  collaborators?: readonly Collaborator[] | undefined;
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number | undefined;
}

interface PluginState {
  collaborators: readonly Collaborator[];
  decorations: DecorationSet;
}

const key = new PluginKey<PluginState>("collaboration-cursors");
const NONE: readonly Collaborator[] = [];

const hasCursor = (c: Collaborator): c is Collaborator & { anchor: number; head: number } => c.anchor != null && c.head != null;

/** Replaces who is here, with positions in the document of the transaction it is on, and says who moved. */
const replaceCollaborators = StateEffect.define<{ collaborators: readonly Collaborator[]; moved: readonly string[] }>({
  name: "replaceCollaborators",
  map: ({ collaborators, moved }, mapping) => ({
    collaborators: collaborators.map((c) => (hasCursor(c) ? { ...c, anchor: mapping.map(c.anchor), head: mapping.map(c.head) } : c)),
    moved,
  }),
});

/** A position inside the document, for one an app resolved against a document a moment older. */
const clamp = (doc: Node, pos: number) => Math.max(0, Math.min(pos, doc.content.size));

function decorate(
  state: EditorState,
  collaborators: readonly Collaborator[],
  caret: (view: EditorView, identity: CollaboratorIdentity) => HTMLElement,
): DecorationSet {
  const decorations: Decoration[] = [];
  for (const c of collaborators) {
    if (!hasCursor(c)) continue;
    const identity = { id: c.id, name: c.name, color: c.color };
    // A new key for each place, so the caret is drawn again where they moved and keeps its element otherwise.
    decorations.push(
      Decoration.widget(c.head, (view) => caret(view, identity), {
        key: `${c.id}:${c.name}:${c.color}:${c.head}`,
        side: 10,
        ignoreSelection: true,
      }),
    );
    if (c.anchor !== c.head) {
      decorations.push(
        Decoration.inline(Math.min(c.anchor, c.head), Math.max(c.anchor, c.head), selectionAttrs(identity, state), {
          inclusiveStart: false,
          inclusiveEnd: true,
        }),
      );
    }
  }
  return DecorationSet.create(state.doc, decorations);
}

function movedBetween(before: readonly Collaborator[], after: readonly Collaborator[]): string[] {
  const was = new Map(before.map((c) => [c.id, c]));
  return after
    .filter((c) => {
      const prev = was.get(c.id);
      return hasCursor(c) && (!prev || prev.anchor !== c.anchor || prev.head !== c.head);
    })
    .map((c) => c.id);
}

/** An editor's carets: whose names show, by who has moved lately. */
class Cursors implements PluginView {
  private readonly detach: () => void;

  constructor(
    view: EditorView,
    readonly activity: Activity,
  ) {
    this.detach = activity.attach();
    for (const c of key.getState(view.state)?.collaborators ?? NONE) activity.seen(c.id);
    // Carets drawn with the editor, before it had this.
    for (const caret of view.dom.querySelectorAll<HTMLElement>("[data-slot=collaborator-caret]")) activity.hold(caret);
  }

  update(view: EditorView, prevState: EditorState) {
    const now = key.getState(view.state);
    const before = key.getState(prevState);
    if (!now || !before || now.collaborators === before.collaborators) return;
    const here = new Set(now.collaborators.map((c) => c.id));
    for (const c of before.collaborators) if (!here.has(c.id)) this.activity.forget(c.id);
  }

  destroy() {
    this.detach();
  }
}

/**
 * Other people's cursors and selections as decorations, from `setCollaborators` or an adapter
 * (`/yjs`, `/loro`, `/automerge`).
 */
export function collaborationCursors({ collaborators, idleAfter }: CollaborationCursorsOptions = {}): Extension {
  return cursorsWith(() => new Activity(idleAfter), collaborators);
}

/**
 * The cursors plugin, with what tells each editor's carets who moved. An adapter passes its own
 * activity, shared by every editor on its awareness, which also marks the carets it draws itself.
 */
export function cursorsWith(activity: () => Activity, initial: readonly Collaborator[] = NONE): Extension {
  const cursors = ViewPlugin.define((view) => new Cursors(view, activity()), { name: "cursors" });
  const caret = (view: EditorView, identity: CollaboratorIdentity) =>
    cursors.get(view)?.activity.caret(identity, view.dom.ownerDocument, view.state) ??
    createCaret(identity, { ownerDocument: view.dom.ownerDocument, state: view.state });
  const cursorsPlugin = new Plugin<PluginState>({
    key,
    state: {
      init: (_, state) => {
        const collaborators = initial.map((c) => (hasCursor(c) ? { ...c, anchor: clamp(state.doc, c.anchor), head: clamp(state.doc, c.head) } : c));
        return { collaborators, decorations: decorate(state, collaborators, caret) };
      },
      apply(tr: Transaction, prev: PluginState, _old: EditorState, state: EditorState): PluginState {
        const next = StateEffect.valuesOf(tr, replaceCollaborators).at(-1);
        if (next) return { collaborators: next.collaborators, decorations: decorate(state, next.collaborators, caret) };
        if (!tr.docChanged) return prev;
        // Another edit moves the cursors with the text, as their own editors move them; a binding's
        // whole-document replace only where it changed something.
        const mapping = changedMapping(tr);
        const collaborators = prev.collaborators.map((c) => (hasCursor(c) ? { ...c, anchor: mapping.map(c.anchor), head: mapping.map(c.head) } : c));
        return { collaborators, decorations: prev.decorations.map(mapping, tr.doc) };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view: cursors.view,
  });
  return [
    plugin.of(cursorsPlugin),
    effectListener(replaceCollaborators, ({ moved }, { view }) => {
      const activity = cursors.get(view)?.activity;
      for (const id of moved) activity?.touch(id);
    }),
  ];
}

const same = (a: readonly Collaborator[], b: readonly Collaborator[]) =>
  samePeople(a, b) && a.every((c, i) => c.anchor === b[i]?.anchor && c.head === b[i]?.head);

/**
 * Replaces who is here and where their cursors are, with positions in the current document. Only
 * the cursors redraw: no document change, and nothing for undo. Positions past the end are clamped.
 * The same people at the same places dispatch nothing.
 */
export function setCollaborators(collaborators: readonly Collaborator[]): Command {
  return (state, dispatch) => {
    const before = key.getState(state);
    if (!before) return false;
    if (dispatch) {
      const { doc } = state;
      const placed = collaborators.map((c) => (hasCursor(c) ? { ...c, anchor: clamp(doc, c.anchor), head: clamp(doc, c.head) } : c));
      if (same(placed, before.collaborators)) return true;
      const moved = movedBetween(before.collaborators, placed);
      dispatch(skipHistory(StateEffect.add(state.tr, replaceCollaborators.of({ collaborators: placed, moved }))));
    }
    return true;
  };
}

/**
 * Who else is here, with their cursors mapped through every change since they were set; null
 * without the extension. A reader whose values are the same while the same people are here with
 * the same names and colors, so `useEditorState(collaborationCursors.collaboratorsOf)` re-renders
 * for a row of avatars when someone arrives or leaves, not when a cursor moves.
 */
export const collaboratorsOf: Reader<readonly Collaborator[] | null> = Object.assign(
  (state: EditorState): readonly Collaborator[] | null => key.getState(state)?.collaborators ?? null,
  { equal: (a: readonly Collaborator[] | null, b: readonly Collaborator[] | null) => a === b || (!!a && !!b && samePeople(a, b)) },
);

/**
 * Keeps `collaboratorsOf(state)` in step with a binding's presence: `read` gives who is here, and
 * `subscribe` calls back when that may have changed. The update goes out after the current one
 * finishes (a presence store may change while the editor is drawing).
 */
export function presencePlugin(
  activity: Activity,
  read: (view: EditorView) => readonly Collaborator[],
  subscribe: (view: EditorView, changed: () => void) => () => void,
): Plugin {
  return new Plugin({
    view(view) {
      let queued = false;
      let gone = false;
      const changed = () => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (gone || view.isDestroyed) return;
          const next = read(view);
          for (const c of next) activity.seen(c.id);
          setCollaborators(next)(view.state, view.dispatch);
        });
      };
      const unsubscribe = subscribe(view, changed);
      changed();
      return {
        destroy() {
          gone = true;
          unsubscribe();
        },
      };
    },
  });
}

/**
 * Whose a binding's transactions are. A CRDT binding draws another peer's change and its undo
 * manager's undo alike (`applied`), so one is this editor's undo or redo (`isHistoryTransaction`)
 * only while this editor's own undo manager runs it (`undoing`), and another peer's change
 * (`isRemoteTransaction`) otherwise: another editor's undo on the same document is that editor's.
 * Asked as the transaction applies, while the undo manager says it is undoing.
 *
 * A transaction the binding drew is another peer's change, the document's first load, or its undo
 * manager's own undo: none is an edit this editor's history may take back. `history` maps its
 * events over them without recording them, as it does over every remote or other history's
 * transaction, so nothing marks them.
 *
 * Which of them is this editor's undo is judged as each applies, by a filter
 * (`filterTransaction`) that leaves the transaction as it is and always lets it through, so a
 * state made with `state.apply` reads the same as a view's.
 */
export function bindingTransactions(applied: (tr: Transaction) => boolean, undoing: (state: EditorState) => boolean): Extension {
  const undone = new WeakSet<Transaction>();
  const isUndone = (tr: Transaction) => undone.has(tr);
  const marks = new Plugin({
    filterTransaction(tr, state) {
      if (applied(tr) && undoing(state)) undone.add(tr);
      return true;
    },
  });
  return [Prec.highest(plugin.of(marks)), remoteTransaction.of((tr) => applied(tr) && !isUndone(tr)), historyTransaction.of(isUndone)];
}

/** Replace the people shown: who is here now, from the app's own presence. */
collaborationCursors.set = setCollaborators;

/** Who else is here in `state`, or null without `collaborationCursors` or a binding's cursors. */
collaborationCursors.collaboratorsOf = collaboratorsOf;
