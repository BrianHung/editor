import {
  definePlugin,
  type Extension,
  facetValue,
  historyTransactions,
  keptPositions,
  positionFinders,
  remoteTransactions,
  union,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition, yCursorPlugin, ySyncPlugin, ySyncPluginKey } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { writeAppended } from "./appended";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs } from "./caret";
import { type Collaborator, collaborationCursors } from "./plugin";
import { presencePlugin } from "./presence";

/** What y-prosemirror's `ySyncPlugin` takes besides the fragment. */
export type YjsSyncOptions = NonNullable<Parameters<typeof ySyncPlugin>[1]>;

/** What y-prosemirror says of a transaction its sync plugin dispatched. */
interface YjsChange {
  isChangeOrigin?: boolean;
  isUndoRedoOperation?: boolean;
}

/**
 * y-prosemirror's `ySyncPlugin` on `fragment`, with what it brings in from other peers known as
 * theirs (`isRemoteTransaction`). Its own undo and redo (`yUndoPlugin`), which it applies as it
 * applies a peer's change, is this editor's edit, an undo (`isHistoryTransaction`), as Yjs's
 * `UndoManager` origin says and y-prosemirror marks it. What other plugins append to either goes
 * to the fragment too (`writeAppended`).
 */
export function defineYjsSync(fragment: Y.XmlFragment, options?: YjsSyncOptions): Extension<never, never> {
  const changeOf = (tr: Transaction): YjsChange | undefined => tr.getMeta(ySyncPluginKey);
  return union(
    definePlugin(ySyncPlugin(fragment, options)),
    // y-prosemirror writes a transaction it didn't draw itself, one that leaves the history alone here.
    definePlugin(
      writeAppended(
        (tr) => changeOf(tr)?.isChangeOrigin === true,
        (view) => view.dispatch(view.state.tr.setMeta("addToHistory", false)),
      ),
    ),
    remoteTransactions.of((tr) => changeOf(tr)?.isChangeOrigin === true && !changeOf(tr)?.isUndoRedoOperation),
    historyTransactions.of((tr) => changeOf(tr)?.isChangeOrigin === true && changeOf(tr)?.isUndoRedoOperation === true),
  );
}

/** Options for `defineYjsCursors`. */
export interface YjsCursorsOptions {
  /** The awareness (y-protocols) people's cursors travel in. */
  awareness: Awareness;
  /** Who is at this editor, written to the awareness's `user` field. Leave it out if the app sets that field. */
  user?: { name: string; color: string };
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number;
}

interface AwarenessUser {
  name?: string;
  color?: string;
}

type ChangeListener = (change: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => void;

/**
 * `awareness` as y-prosemirror's cursor plugin should hear it: without changes to this client's own
 * state alone. The plugin redraws on every change, and it sets this client's cursor itself as the
 * selection moves, so each move would be redrawn once more after the fact. In a view that commits
 * a redraw later than its transaction (react-prosemirror's), that redraw writes the selection back
 * over a key pressed meanwhile: Shift+ArrowLeft three times selected two characters.
 */
function othersIn(awareness: Awareness): Awareness {
  const heard = new WeakMap<ChangeListener, ChangeListener>();
  const on = (name: string, listener: ChangeListener) => {
    if (name !== "change") return awareness.on(name, listener);
    const filtered: ChangeListener = (change, origin) => {
      if ([...change.added, ...change.updated, ...change.removed].some((id) => id !== awareness.clientID)) listener(change, origin);
    };
    heard.set(listener, filtered);
    awareness.on(name, filtered);
  };
  const off = (name: string, listener: ChangeListener) => awareness.off(name, heard.get(listener) ?? listener);
  return new Proxy(awareness, { get: (target, key, receiver) => (key === "on" ? on : key === "off" ? off : Reflect.get(target, key, receiver)) });
}

/**
 * Other people's cursors from a Yjs awareness, through y-prosemirror's `yCursorPlugin` drawing this
 * package's carets.
 */
export function defineYjsCursors({ awareness, user, idleAfter = DEFAULT_IDLE_AFTER }: YjsCursorsOptions): Extension<never, never> {
  const activity = new Activity(idleAfter);
  // y-prosemirror builds a caret with no view to hand: in the document of the view it draws in, which
  // the presence below remembers (it draws once the view has made its binding).
  let ownerDocument: Document | null = null;
  const identity = (u: AwarenessUser | undefined, clientId: number) => identify(String(clientId), u, String(clientId));
  const cursors = yCursorPlugin(othersIn(awareness), {
    cursorBuilder: (u: AwarenessUser, clientId: number) => activity.caret(identity(u, clientId), ownerDocument ?? document),
    selectionBuilder: (u: AwarenessUser, clientId: number) => selectionAttrs(identity(u, clientId)),
  });

  const read = () => {
    const here: Collaborator[] = [];
    awareness.getStates().forEach((state, clientId) => {
      if (clientId !== awareness.clientID) here.push(identity(state.user, clientId));
    });
    return here.sort((a, b) => a.id.localeCompare(b.id));
  };

  const presence = presencePlugin(activity, read, (view, changed) => {
    ownerDocument = view.dom.ownerDocument;
    if (user) awareness.setLocalStateField("user", user);
    const last = new Map<number, string>();
    const onChange = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
      for (const clientId of [...added, ...updated]) {
        if (clientId === awareness.clientID) continue;
        const cursor = JSON.stringify(awareness.getStates().get(clientId)?.cursor ?? null);
        if (cursor !== last.get(clientId)) {
          last.set(clientId, cursor);
          if (cursor !== "null") activity.touch(String(clientId));
        }
      }
      for (const clientId of removed) {
        last.delete(clientId);
        activity.forget(String(clientId));
      }
      changed();
    };
    // Typing at a caret leaves its relative position as it was: whoever wrote to the document is moving too.
    const onTransaction = (tr: Y.Transaction) => {
      if (tr.local) return;
      for (const [clientId, clock] of tr.afterState) {
        if (clientId !== awareness.clientID && clock > (tr.beforeState.get(clientId) ?? 0)) activity.touch(String(clientId));
      }
    };
    awareness.on("change", onChange);
    awareness.doc.on("afterTransaction", onTransaction);
    return () => {
      awareness.off("change", onChange);
      awareness.doc.off("afterTransaction", onTransaction);
      // Let go of the document with the view, unless a later view of this extension has taken it.
      if (ownerDocument === view.dom.ownerDocument) ownerDocument = null;
    };
  });

  return union(collaborationCursors({ activity }), definePlugin([cursors, presence]));
}

/** The binding's own record, as y-prosemirror keeps it in its plugin state. */
interface Binding {
  type: Y.XmlFragment;
  doc: Y.Doc;
  mapping: Parameters<typeof absolutePositionToRelativePosition>[2];
}

const bindingOf = (state: EditorState): Binding | null => ySyncPluginKey.getState(state)?.binding ?? null;

/** The positions kept for a document, as Yjs relative positions by position and side, and the binding they are in. */
interface Kept {
  binding: Binding;
  positions: Map<string, Y.RelativePosition>;
}

const keyOf = (pos: number, assoc: -1 | 1) => `${pos}:${assoc}`;

/** A Yjs relative position for `pos`, on its side: `assoc` -1 sticks to what is before it, 1 to what is after. */
function relativeOf(binding: Binding, pos: number, assoc: -1 | 1): Y.RelativePosition | null {
  const right = absolutePositionToRelativePosition(pos, binding.type, binding.mapping);
  if (assoc > 0) return right;
  const at = Y.createAbsolutePositionFromRelativePosition(right, binding.doc);
  return at && Y.createRelativePositionFromTypeIndex(at.type, at.index, -1);
}

/**
 * Positions other plugins keep (`keptPositions`: a comment's ends) found again after another
 * peer's change, and Yjs's own undo, through Yjs relative positions, as y-prosemirror keeps the
 * selection: exactly, where a diff of the document can only guess (beside a repeated character),
 * and back inside text an undo puts back, which Yjs follows to the restored copy. Put it after
 * `defineYjsSync`.
 */
export function defineYjsPositions(): Extension<never, never> {
  // By document: a change's plugins see the state being made, where the binding's own state isn't yet.
  const kept = new WeakMap<Node, Kept>();
  const last = new WeakMap<Binding, Kept>();
  const keep = (state: EditorState) => {
    const binding = bindingOf(state);
    if (!binding) return;
    const had = last.get(binding);
    // The same document (the selection moved): only positions new since are made, none found again.
    if (had && kept.get(state.doc) === had) {
      for (const list of facetValue(state, keptPositions))
        for (const { pos, assoc } of list(state)) {
          const key = keyOf(pos, assoc);
          if (had.positions.has(key)) continue;
          const relative = relativeOf(binding, pos, assoc);
          if (relative) had.positions.set(key, relative);
        }
      return;
    }
    // A position kept before that is still where one is wanted stays as it was: if its text was
    // deleted, it still names that text, so an undo that puts the text back puts it back inside.
    const before = new Map<string, Y.RelativePosition>();
    for (const [key, relative] of had?.positions ?? []) {
      const pos = relativePositionToAbsolutePosition(binding.doc, binding.type, relative, binding.mapping);
      const at = keyOf(pos ?? -1, key.endsWith(":1") ? 1 : -1);
      if (pos !== null && !before.has(at)) before.set(at, relative);
    }
    const positions = new Map<string, Y.RelativePosition>();
    for (const list of facetValue(state, keptPositions))
      for (const { pos, assoc } of list(state)) {
        const key = keyOf(pos, assoc);
        if (positions.has(key)) continue;
        const relative = before.get(key) ?? relativeOf(binding, pos, assoc);
        if (relative) positions.set(key, relative);
      }
    const record = { binding, positions };
    last.set(binding, record);
    kept.set(state.doc, record);
  };
  return union(
    // After the binding's own view, which has written the document to Yjs by then.
    definePlugin(() => new Plugin({ view: (view) => (keep(view.state), { update: (view) => keep(view.state) }) })),
    positionFinders.of((tr) => {
      const record = kept.get(tr.before);
      if (!record || tr.getMeta(ySyncPluginKey)?.isChangeOrigin !== true) return null;
      const { binding, positions } = record;
      return (pos, assoc) => {
        const relative = positions.get(keyOf(pos, assoc));
        return relative ? relativePositionToAbsolutePosition(binding.doc, binding.type, relative, binding.mapping) : null;
      };
    }),
  );
}
