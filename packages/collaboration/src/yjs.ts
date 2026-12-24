import { type Extension, plugin, Prec, redo, skipHistory, skipsHistory, undo, union } from "@editor-components/core";
import { nodeMarksAsAttrs, keptPosition, positionFinder } from "@editor-components/core/binding";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import {
  absolutePositionToRelativePosition,
  type ProsemirrorBinding,
  relativePositionToAbsolutePosition,
  yCursorPlugin,
  redoCommand,
  undoCommand,
  ySyncPlugin,
  ySyncPluginKey,
  yUndoPlugin,
  yUndoPluginKey,
} from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { Activity, DEFAULT_IDLE_AFTER, identify, selectionAttrs, bindingTransactions, type Collaborator, cursorsWith, presencePlugin } from "./plugin";
import type { EditorView } from "prosemirror-view";

const key = new PluginKey<boolean>("writeAppended");

/**
 * A binding draws what it brings in (another peer's change, or this editor's own undo) as a
 * transaction it doesn't write back, so what other plugins append to that transaction (a new
 * block's id, a table made whole) would stay in this editor, unseen by the replica and its peers
 * until the next edit here carried it along. This notes when a transaction the binding `drew` had
 * such an append, and once the binding has finished drawing, `write`s the document to the replica:
 * in a task of its own, as loro-prosemirror's undo ends in one.
 */
function writeAppended(drew: (tr: Transaction) => boolean, write: (view: EditorView) => void) {
  return new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply(tr, appended) {
        const root: Transaction | undefined = tr.getMeta("appendedTransaction");
        return root !== undefined && drew(root) && (appended || tr.docChanged);
      },
    },
    view: (view) => {
      const win = view.dom.ownerDocument.defaultView ?? globalThis;
      let timer: ReturnType<typeof win.setTimeout> | undefined;
      return {
        update(view) {
          if (!key.getState(view.state) || timer !== undefined) return;
          timer = win.setTimeout(() => {
            timer = undefined;
            write(view);
          });
        },
        destroy: () => win.clearTimeout(timer),
      };
    },
  });
}

/** What y-prosemirror's `ySyncPlugin` takes besides the fragment. */
export type YjsSyncOptions = NonNullable<Parameters<typeof ySyncPlugin>[1]>;

const guarded = new WeakSet<ProsemirrorBinding>();

/**
 * y-prosemirror puts a node selection back after another peer's change where the node was, and
 * throws where that peer deleted it and no node follows: the change is then never drawn, and the
 * editor parts from its document. Such a change is drawn again with the selection put back as text
 * there (docs/upstream/y-prosemirror-node-selection.md). Its view goes before the binding's, which
 * starts listening to the fragment with the drawing as it is then.
 */
const nodeSelectionGuard = new Plugin({
  view(view) {
    const binding: ProsemirrorBinding | undefined = ySyncPluginKey.getState(view.state)?.binding;
    if (binding && !guarded.has(binding)) {
      guarded.add(binding);
      const draw: (...args: unknown[]) => void = binding._observeFunction;
      binding._observeFunction = (...args: unknown[]) => {
        const selection = binding.beforeTransactionSelection;
        try {
          draw(...args);
        } catch (error) {
          if (selection?.type !== "node") throw error;
          binding.beforeTransactionSelection = { ...selection, type: "text" };
          draw(...args);
        }
      };
    }
    return {};
  },
});

/**
 * `sync`, y-prosemirror's plugin, reading what a plugin appended to a transaction kept out of the
 * history, or to one the binding drew, as kept out too, as prosemirror-history reads it: y-prosemirror
 * reads each transaction's `addToHistory` alone, and the last one's decides whether its undo manager
 * records the write. Without it a block id given to a block an upload put in made the upload undoable.
 */
function followingRoots(sync: Plugin): Plugin {
  const field = sync.spec.state;
  if (!field) return sync;
  return new Plugin({
    ...sync.spec,
    state: {
      init: field.init,
      apply(tr, value, old, next) {
        const state = field.apply(tr, value, old, next);
        const root: Transaction | undefined = tr.getMeta("appendedTransaction");
        if (root && (skipsHistory(root) || root.getMeta(ySyncPluginKey)?.isChangeOrigin === true)) state.addToHistory = false;
        return state;
      },
    },
  });
}

/**
 * `sync`, y-prosemirror's plugin, keeping what it drew when ProseMirror only makes its view again, as
 * it makes every plugin's when the plugins change (a compartment reconfigured, going offline). Its view
 * draws the whole document from the fragment as it starts, putting the selection back as text at its
 * old ends, which a node selection's aren't. The same view on the document it last drew needs no
 * drawing (docs/upstream/y-prosemirror-rerender.md).
 */
function keptDrawing(sync: Plugin): Plugin {
  const make = sync.spec.view;
  if (!make) return sync;
  // The view and document it last drew: y-prosemirror's binding is one fragment's in one view.
  let drawn: { view: EditorView; doc: Node } | null = null;
  return new Plugin({
    ...sync.spec,
    view(view) {
      const binding: ProsemirrorBinding | undefined = ySyncPluginKey.getState(view.state)?.binding;
      const kept = !!binding && drawn?.view === view && drawn.doc === view.state.doc;
      const rerender = binding?._forceRerender;
      if (binding && kept) binding._forceRerender = () => {};
      const made = make(view);
      if (binding && kept && rerender) binding._forceRerender = rerender;
      drawn = { view, doc: view.state.doc };
      return {
        update(at, before) {
          made.update?.(at, before);
          drawn = { view: at, doc: at.state.doc };
        },
        destroy: () => made.destroy?.(),
      };
    },
  });
}

/**
 * y-prosemirror's `ySyncPlugin` on `fragment`, with what it brings in from other peers known as
 * theirs (`isRemoteTransaction`). An undo or redo of this editor's own undo manager
 * (`yUndoPlugin`), which it applies as it applies a peer's change, is this editor's
 * (`isHistoryTransaction`); another editor's on the same `Y.Doc` is a peer's. What other plugins
 * append to either goes to the fragment too (`writeAppended`). y-prosemirror writes a node's
 * attributes but not its marks, so they go as an attribute (`nodeMarksAsAttrs`), and a node
 * selection another peer's change took the node from is kept as text (`nodeSelectionGuard`). Plugins
 * changing keep what it drew (`keptDrawing`).
 */
export function yjsSync(fragment: Y.XmlFragment, options?: YjsSyncOptions): Extension {
  return union(
    nodeMarksAsAttrs(),
    plugin.of([nodeSelectionGuard, keptDrawing(followingRoots(ySyncPlugin(fragment, options)))]),
    // y-prosemirror writes a transaction it didn't draw itself, one that leaves the history alone here.
    plugin.of(
      writeAppended(
        (tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true,
        (view) => view.dispatch(skipHistory(view.state.tr)),
      ),
    ),
    bindingTransactions(
      (tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true,
      (state) => {
        const manager = yUndoPluginKey.getState(state)?.undoManager;
        return !!manager && (manager.undoing || manager.redoing);
      },
    ),
  );
}

/** What y-prosemirror's `yUndoPlugin` takes. */
export type YjsUndoOptions = NonNullable<Parameters<typeof yUndoPlugin>[0]>;

type StackItem = { stackItem: Y.UndoManager["undoStack"][number] };

/** How many views draw each undo manager, so one is destroyed only once none does. */
const drawing = new WeakMap<object, number>();

/**
 * y-prosemirror's `yUndoPlugin`, as the editor's undo and redo (⌘Z, the Undo button): they take back
 * only this person's changes, and stop there rather than reach another history (`basicSetup`'s).
 * Made once, so its undo manager and stack outlive a reconfigure. ProseMirror draws a reconfigured
 * state's plugin views anew (a compartment filled, such as a connection turned on), and
 * y-prosemirror's view destroys the manager as it goes, after which undo does nothing; here the
 * manager goes once no view draws it, and each selection kept with a stack item is the binding's
 * of the moment, not the first one's.
 */
function yjsUndo(options?: YjsUndoOptions): Extension {
  const made = yUndoPlugin(options);
  const managerOf = (state: EditorState) => yUndoPluginKey.getState(state)?.undoManager;
  const bindingIn = (state: EditorState): ProsemirrorBinding | undefined => ySyncPluginKey.getState(state)?.binding;
  const undoPlugin = new Plugin({
    ...made.spec,
    view(view) {
      const manager = managerOf(view.state);
      if (!manager) return {};
      const added = ({ stackItem }: StackItem) => {
        const binding = bindingIn(view.state);
        if (binding) stackItem.meta.set(binding, yUndoPluginKey.getState(view.state)?.prevSel);
      };
      const popped = ({ stackItem }: StackItem) => {
        const binding = bindingIn(view.state);
        if (binding) binding.beforeTransactionSelection = stackItem.meta.get(binding) ?? binding.beforeTransactionSelection;
      };
      manager.on("stack-item-added", added);
      manager.on("stack-item-popped", popped);
      drawing.set(manager, (drawing.get(manager) ?? 0) + 1);
      return {
        destroy() {
          manager.off("stack-item-added", added);
          manager.off("stack-item-popped", popped);
          drawing.set(manager, (drawing.get(manager) ?? 1) - 1);
          // A reconfigure draws the new views right after destroying the old ones.
          queueMicrotask(() => {
            if (!drawing.get(manager)) manager.destroy();
          });
        },
      };
    },
  });
  const only =
    (command: Command): Command =>
    (state, dispatch, view) =>
      command(state, dispatch, view) || (dispatch !== undefined && managerOf(state) !== undefined);
  return union(plugin.of(undoPlugin), Prec.highest(union(undo.handler.of(only(undoCommand)), redo.handler.of(only(redoCommand)))));
}

/** Options for `yjsSync.cursors`. */
export interface YjsCursorsOptions {
  /** The awareness (y-protocols) people's cursors travel in. */
  awareness: Awareness;
  /** Who is at this editor, written to the awareness's `user` field. Leave it out if the app sets that field. */
  user?: { name: string; color: string } | undefined;
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number | undefined;
}

interface AwarenessUser {
  name?: string | undefined;
  color?: string | undefined;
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
function yjsCursors({ awareness, user, idleAfter = DEFAULT_IDLE_AFTER }: YjsCursorsOptions): Extension {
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

  return union(
    cursorsWith(() => activity),
    plugin.of([cursors, presence]),
  );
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
 * Positions other plugins keep (`keptPosition`: a comment's ends) found again after another
 * peer's change, and Yjs's own undo, through Yjs relative positions, as y-prosemirror keeps the
 * selection: exactly, where a diff of the document can only guess (beside a repeated character),
 * and back inside text an undo puts back, which Yjs follows to the restored copy. Put it after
 * `yjsSync`.
 */
function yjsPositions(): Extension {
  // By document: a change's plugins see the state being made, where the binding's own state isn't yet.
  const kept = new WeakMap<Node, Kept>();
  const last = new WeakMap<Binding, Kept>();
  const keep = (state: EditorState) => {
    const binding = bindingOf(state);
    if (!binding) return;
    const had = last.get(binding);
    // The same document (the selection moved): only positions new since are made, none found again.
    if (had && kept.get(state.doc) === had) {
      for (const list of keptPosition.get(state))
        for (const { pos, assoc } of list) {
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
    for (const list of keptPosition.get(state))
      for (const { pos, assoc } of list) {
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
    plugin.compute([], () => new Plugin({ view: (view) => (keep(view.state), { update: (view) => keep(view.state) }) })),
    positionFinder.of((tr) => {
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

/** Undo and redo of this person's own changes, as y-prosemirror's undo manager keeps them. */
yjsSync.undo = yjsUndo;

/** Other people's cursors and selections, from the Yjs awareness, and this person's, published to it. */
yjsSync.cursors = yjsCursors;

/** Positions that survive concurrent edits, as Yjs relative positions, for a binding's own anchors. */
yjsSync.positions = yjsPositions;
