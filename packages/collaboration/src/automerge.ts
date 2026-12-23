import * as A from "@automerge/automerge/slim";
import { type DocHandle, pmDocFromSpans, SchemaAdapter, syncPlugin } from "@automerge/prosemirror";
import { StateEffect, type Extension, plugin, Prec, transactionListener, union, ViewPlugin, editorError, skipsHistory } from "@editor-components/core";
import { isRemoteTransaction, keepsBlockMarks, remoteEffect, remoteTransaction } from "@editor-components/core/binding";

import { Fragment, type Node, type Schema } from "prosemirror-model";
import { Plugin, type PluginView, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { editorPosAt, textIndexAt } from "./automerge-positions";
import { Activity, type Collaborator, cursorsWith, DEFAULT_IDLE_AFTER, identify, presencePlugin } from "./plugin";

/** Where a person's cursor is, as Automerge cursors into the text: what travels in presence. */
export interface AutomergeCursor {
  anchor: A.Cursor;
  head: A.Cursor;
}

/** What `automergeSync.cursors` reads from presence: each person's `user` and `cursor` channels. */
export interface AutomergeCursorPresence {
  user?: { name: string; color: string } | undefined;
  cursor?: AutomergeCursor | null | undefined;
}

/**
 * The part of automerge-repo's `Presence` this uses, so any version with it (or a presence of your
 * own of the same shape) fits.
 */
export interface AutomergePresence {
  broadcast(channel: string, value: unknown): void;
  getLocalState(): Record<string, unknown> | undefined;
  getPeerStates(): { value: Record<string, { value: AutomergeCursorPresence }> };
  on(event: "update", listener: (e: AutomergePresenceEvent) => void): unknown;
  on(event: "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
  off(event: "update", listener: (e: AutomergePresenceEvent) => void): unknown;
  off(event: "snapshot" | "goodbye" | "pruning", listener: () => void): unknown;
}

/** What a presence event says: an `update` names the peer and the channel it changed. */
export interface AutomergePresenceEvent {
  peerId?: string | undefined;
  channel?: string | undefined;
  value?: unknown;
}

/** The document the text is in: a `DocHandle`, or anything with its `doc()`. */
export interface AutomergeDocHandle {
  doc(): A.Doc<unknown> | undefined;
}

/** Options for `automergeSync.cursors`. */
export interface AutomergeCursorsOptions {
  /** The handle @automerge/prosemirror's `syncPlugin` edits through. */
  handle: AutomergeDocHandle;
  /** The path to the text in the document, as given to `syncPlugin`. */
  path: A.Prop[];
  /** The schema adapter given to `syncPlugin`. */
  adapter: SchemaAdapter;
  /** automerge-repo's `Presence` for the document (started by the app). */
  presence: AutomergePresence;
  /** Who is at this editor, broadcast on the `user` channel. Leave it out if the app broadcasts it. */
  user?: { name: string; color: string } | undefined;
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number | undefined;
}

/** Where the text is: the handle, the path to it, and the adapter, as given to `syncPlugin`. */
type Text = Pick<AutomergeCursorsOptions, "handle" | "path" | "adapter">;

/**
 * One version of the Automerge document as the editor reads it: its spans, the editor document they
 * make, and the positions of the cursors placed in it so far. Made once per version, so a selection
 * moving, or one peer's cursor, converts nothing the last call already did.
 */
interface Version {
  doc: A.Doc<unknown>;
  spans: A.Span[];
  pm: Node;
  placed: Map<A.Cursor, number | null>;
}

const versions = new WeakMap<Text, Version>();

function versionOf(text: Text): Version | null {
  const doc = text.handle.doc();
  if (!doc) return null;
  let version = versions.get(text);
  if (version?.doc !== doc) {
    const spans = A.spans(doc, text.path);
    version = { doc, spans, pm: pmDocFromSpans(text.adapter, spans), placed: new Map() };
    versions.set(text, version);
  }
  return version;
}

/** Where an Automerge cursor points in the editor, or null for text this replica hasn't received yet. */
function place(text: Text, version: Version, cursor: A.Cursor): number | null {
  let pos = version.placed.get(cursor);
  if (pos === undefined) {
    try {
      pos = editorPosAt(text.adapter, version.spans, A.getCursorPosition(version.doc, text.path, cursor));
    } catch {
      // Automerge throws for a cursor into changes this replica hasn't received: no place yet.
      pos = null;
    }
    version.placed.set(cursor, pos);
  }
  return pos;
}

/** The people in `presence`, by id, each placed where their cursor points in a document of `size`. */
function peersIn(text: Text, presence: AutomergePresence, size: number): Collaborator[] {
  const version = versionOf(text);
  const here: Collaborator[] = [];
  for (const [id, { value }] of Object.entries(presence.getPeerStates().value)) {
    const who = identify(id, value.user);
    const anchor = version && value.cursor ? place(text, version, value.cursor.anchor) : null;
    const head = version && value.cursor ? place(text, version, value.cursor.head) : null;
    here.push(anchor != null && head != null && anchor <= size && head <= size ? { ...who, anchor, head } : who);
  }
  return here.sort((a, b) => a.id.localeCompare(b.id));
}

/** `view`'s selection as Automerge cursors, or null where it has none in the text yet. */
function cursorOf(text: Text, view: EditorView): AutomergeCursor | null {
  const version = versionOf(text);
  if (!version) return null;
  const { doc, spans, pm } = version;
  const { anchor, head } = view.state.selection;
  const a = textIndexAt(text.adapter, spans, anchor, pm);
  const h = anchor === head ? a : textIndexAt(text.adapter, spans, head, pm);
  try {
    return { anchor: A.getCursor(doc, text.path, a), head: A.getCursor(doc, text.path, h) };
  } catch {
    // An index past the text's end, while the binding catches up.
    return null;
  }
}

/** Sends a view's cursor on the `cursor` channel while it has focus, and null when it hasn't. */
class CursorPublisher implements PluginView {
  private sent: string | null = null;

  constructor(
    private readonly view: EditorView,
    private readonly text: Text,
    private readonly presence: AutomergePresence,
  ) {
    view.dom.addEventListener("focusin", this.focus);
    view.dom.addEventListener("focusout", this.focus);
  }

  /** Send the cursor if it moved, or anyway with `again`. */
  publish(again = false) {
    if (!this.text.handle.doc()) return;
    if (!this.view.hasFocus()) return this.send(null);
    const cursor = cursorOf(this.text, this.view);
    if (cursor) this.send(cursor, again);
  }

  private send(cursor: AutomergeCursor | null, again = false) {
    const key = cursor && `${cursor.anchor}|${cursor.head}`;
    if (key === this.sent && !again) return;
    this.sent = key;
    this.presence.broadcast("cursor", cursor);
  }

  private focus = () => this.publish();

  destroy() {
    this.view.dom.removeEventListener("focusin", this.focus);
    this.view.dom.removeEventListener("focusout", this.focus);
    this.send(null);
  }
}

const PRESENCE_EVENTS = ["snapshot", "goodbye", "pruning"] as const;

/**
 * Other people's cursors from automerge-repo's `Presence`, this editor's sent as Automerge cursors
 * on the `cursor` channel while it has focus.
 */
function automergeCursors({ handle, path, adapter, presence, user, idleAfter = DEFAULT_IDLE_AFTER }: AutomergeCursorsOptions): Extension {
  const activity = new Activity(idleAfter);
  const text: Text = { handle, path, adapter };

  const listen = presencePlugin(
    activity,
    (view) => peersIn(text, presence, view.state.doc.content.size),
    (_view, changed) => {
      if (user) presence.broadcast("user", user);
      const update = (e: AutomergePresenceEvent) => {
        // A cursor sent again unchanged is someone typing at it: their name shows.
        if (e.peerId && e.channel === "cursor" && e.value) activity.touch(e.peerId);
        changed();
      };
      presence.on("update", update);
      for (const event of PRESENCE_EVENTS) presence.on(event, changed);
      return () => {
        presence.off("update", update);
        for (const event of PRESENCE_EVENTS) presence.off(event, changed);
      };
    },
  );

  const publishers = ViewPlugin.define((view) => new CursorPublisher(view, text, presence), { name: "publishers" });
  // Sent again after each edit made here, though an Automerge cursor doesn't move as text is typed
  // before it, so others see this person typing. Another peer's edits only move it.
  const published = transactionListener.of(({ view, transactions, startState, state }) => {
    const typed = transactions.some((tr) => tr.docChanged && !skipsHistory(tr) && !isRemoteTransaction(tr, state));
    if (typed || startState.doc !== state.doc || !state.selection.eq(startState.selection)) publishers.get(view)?.publish(typed);
  });

  return union(
    cursorsWith(() => activity),
    plugin.of(listen),
    publishers,
    published,
  );
}

/** Options for `automergeSync`: what @automerge/prosemirror's `syncPlugin` takes. */
export interface AutomergeSyncOptions<T = unknown> {
  /** The document the text is in: a `DocHandle` from automerge-repo, or anything of its shape. */
  handle: DocHandle<T>;
  /** The path to the text in the document. */
  path: A.Prop[];
  /** The schema adapter, whose node and mark types are taken from the editor's schema of the same names. */
  adapter: SchemaAdapter;
}

/**
 * The adapter's mappings with the editor's own node and mark types: the binding makes nodes from
 * them, so they must be the editor's, not the copies the adapter made its schema with.
 */
function withSchema(adapter: SchemaAdapter, schema: Schema): SchemaAdapter {
  const missing = (name: string): never => {
    throw editorError("collaboration/not-in-schema", `"${name}" isn't in the editor's schema.`, { kind: RangeError });
  };
  const node = ({ name }: { name: string }) => schema.nodes[name] ?? missing(name);
  const mark = ({ name }: { name: string }) => schema.marks[name] ?? missing(name);
  return Object.assign(Object.create(SchemaAdapter.prototype), adapter, {
    schema,
    unknownBlock: node(adapter.unknownBlock),
    unknownLeaf: node(adapter.unknownLeaf),
    unknownMark: mark(adapter.unknownMark),
    nodeMappings: adapter.nodeMappings.map((m) => ({ ...m, outer: m.outer && node(m.outer), content: node(m.content) })),
    markMappings: adapter.markMappings.map((m) => ({ ...m, prosemirrorMark: mark(m.prosemirrorMark) })),
  });
}

/**
 * `tr`, the binding's drawing of another peer's change, made to show `held`, the document its
 * replica holds after the change: the top-level blocks between the first and last that differ are
 * replaced with the replica's. Where the drawing was right, as it nearly always is, nothing.
 */
function showing(tr: Transaction, held: Node): Transaction {
  const [shown, wanted] = [tr.doc.content, held.content];
  let start = 0;
  while (start < shown.childCount && start < wanted.childCount && shown.child(start).eq(wanted.child(start))) start++;
  if (start === shown.childCount && start === wanted.childCount) return tr;
  let [end, endWanted] = [shown.childCount, wanted.childCount];
  while (end > start && endWanted > start && shown.child(end - 1).eq(wanted.child(endWanted - 1))) end--, endWanted--;
  let [from, to] = [0, 0];
  shown.forEach((child, offset, index) => {
    if (index < start) from = offset + child.nodeSize;
    if (index < end) to = offset + child.nodeSize;
  });
  return tr.replaceWith(from, Math.max(from, to), Fragment.from(wanted.content.slice(start, endWanted)));
}

/**
 * @automerge/prosemirror's `syncPlugin` for this editor, with what it brings in from other peers
 * known as theirs (`isRemoteTransaction`). The plugin marks nothing on the transactions it
 * dispatches, so it is given the handle through one that notes when it is applying another peer's
 * change, and the first transaction asked about meanwhile, the change, is another peer's: a filter
 * that leaves it as it is notes which it was, so `state.apply` knows it as a view does. What plugins
 * append to it, or a plugin view dispatches in answer, is this editor's own. Automerge
 * has no undo manager of its own: undo is the editor's history (`history`). Made once per
 * schema, so a reconfigure keeps it. Its blocks carry attributes only as the adapter maps them, and
 * the nodes around them none, so it keeps no marks on blocks (`keepsBlockMarks`): a suggestion
 * recorded as blocks replaced is refused.
 *
 * The plugin draws a peer's change from Automerge's patches, which for several changes arriving
 * together (a sync message's, or ones held back until what they follow came) it can draw wrong, or
 * throw on (docs/upstream/automerge-prosemirror-batches.md). So what the replica holds is shown
 * after the change, by a transaction of the peer's appended to it (`showing`), and a change it threw
 * on is drawn from that alone.
 */
export function automergeSync<T>({ handle, path, adapter }: AutomergeSyncOptions<T>): Extension {
  // The peer's change the binding is applying, with its transaction once one is asked about.
  let applying: { doc: A.Doc<T>; tr: Transaction | null } | null = null;
  // Each peer's change the editor applied, with the replica's document after it.
  const drawn = new WeakMap<Transaction, A.Doc<T>>();
  type Listener = Parameters<DocHandle<T>["on"]>[1];
  const wrapped = new WeakMap<Listener, Listener>();
  const wrap = (listener: Listener): Listener => {
    let marked = wrapped.get(listener);
    if (!marked) {
      marked = (change) => {
        const current: { doc: A.Doc<T>; tr: Transaction | null } = { doc: change.doc, tr: null };
        applying = current;
        try {
          listener(change);
        } catch (error) {
          // Thrown after the change was dispatched, it isn't the drawing's.
          if (current.tr) throw error;
          // Drawn again from no patches: an empty transaction, which `showing` fills.
          listener({ ...change, patches: [] });
        } finally {
          applying = null;
        }
      };
      wrapped.set(listener, marked);
    }
    return marked;
  };
  const noting: DocHandle<T> = {
    doc: () => handle.doc(),
    change: (fn) => handle.change(fn),
    on: (event, listener) => handle.on(event, wrap(listener)),
    off: (event, listener) => handle.off(event, wrapped.get(listener) ?? listener),
  };
  let made: { schema: Schema; adapter: SchemaAdapter; plugin: ReturnType<typeof syncPlugin> } | null = null;
  const showsReplica = new Plugin({
    filterTransaction(tr) {
      if (applying && !applying.tr) {
        applying.tr = tr;
        drawn.set(tr, applying.doc);
      }
      return true;
    },
    appendTransaction(trs, _before, state) {
      const doc = drawn.get(trs[0] ?? state.tr);
      if (!doc || !made) return null;
      const shown = showing(state.tr, pmDocFromSpans(made.adapter, A.spans(doc, path)));
      return shown.docChanged ? StateEffect.add(shown, remoteEffect.of(true)) : null;
    },
  });
  return union(
    keepsBlockMarks.of(false),
    plugin.compute([], ({ schema }) => {
      if (made?.schema !== schema) {
        const mapped = withSchema(adapter, schema);
        made = { schema, adapter: mapped, plugin: syncPlugin({ adapter: mapped, handle: noting, path }) };
      }
      return made.plugin;
    }),
    // The first filter, so the change is noted before a later one asks whose it is.
    Prec.highest(plugin.of(showsReplica)),
    // Until then, the change is whatever is asked about while it applies: a view's dispatch asks its rewrite first.
    remoteTransaction.of((tr) => drawn.has(tr) || applying?.tr === null),
  );
}

/** Other people's cursors and selections, from automerge-repo's presence, and this person's, published to it. */
automergeSync.cursors = automergeCursors;
