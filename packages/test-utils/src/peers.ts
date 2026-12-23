import { createState, StateEffect, type Extension, plugin, union, changedMapping, skipHistory } from "@editor-components/core";
import { filterDispatch, recordTransactions, positionFinder, remoteEffect } from "@editor-components/core/binding";

import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type Mapping, Step } from "prosemirror-transform";
import { type Builders, docOf, type Tagged } from "./builders";

/** One person's copy of a shared document. */
export interface Peer {
  readonly name: string;
  state: EditorState;
  /**
   * The view that shows this peer, if one does: what the peer applies is recorded for its listeners
   * (core's `recordTransactions`), as a view's `dispatchTransaction` records it. Show it each new state
   * with `view.updateState(peer.state)`.
   */
  view?: EditorView | undefined;
  /** Make an edit here, as the person would: dispatched as a view does (through the dispatch filters), plugins append to it, and it waits to be sent. */
  edit(make: (state: EditorState) => Transaction): void;
}

/** The steps a whole-document replace stands for, as a binding knows them: where they took each position. */
const wroteAs = StateEffect.define<Mapping>({ name: "wroteAs" });

/** Positions found through the steps a whole-document replace stands for, as a binding that follows them (`positionFinder`) finds them. */
const followSteps = positionFinder.of((tr) => {
  const mapping = StateEffect.valuesOf(tr, wroteAs).at(-1);
  // Step by step, as a peer taking the steps themselves maps through them.
  return mapping ? (pos, assoc) => mapping.maps.reduce((at, map) => map.map(at, assoc), pos) : null;
});

/** Options for `collabPeers`. */
export interface CollabPeersOptions {
  /**
   * Deliver each remote change as one step that replaces the whole document with what it is now, as
   * y-prosemirror does, rather than as the steps that made it (prosemirror-collab). The selection is
   * kept where it was in the text, as y-prosemirror keeps it through relative positions.
   */
  wholeDocument?: boolean | undefined;
  /**
   * With `wholeDocument`, find kept positions (`keptPosition`) through the steps the change stands
   * for, as a binding that follows them does (y-prosemirror through relative positions). Default
   * true; false leaves them to `changedMapping`'s diff.
   */
  findPositions?: boolean | undefined;
}

/**
 * Peers editing one document through prosemirror-collab, `sync()` sending what each wrote to the
 * others as remote transactions. With `wholeDocument`, a peer takes each change in as one
 * whole-document replace.
 */
export function collabPeers(
  content: string | Record<string, unknown> | ((nodes: Builders) => Tagged),
  extensions: Record<string, Extension>,
  { wholeDocument = false, findPositions = true }: CollabPeersOptions = {},
) {
  // Steps travel as JSON, as over a network: each peer has its own schema.
  const log: { step: Record<string, unknown>; client: string }[] = [];
  const members = Object.entries(extensions).map(([name, extension]) => {
    const state = createState(
      wholeDocument
        ? findPositions
          ? union(extension, followSteps)
          : extension
        : union(
            extension,
            plugin.compute([], () => collab({ clientID: name })),
          ),
      { content: typeof content === "function" ? docOf(extension, content) : content },
    );
    // What runs prosemirror-collab: the state itself, or the copy beside it.
    let shadow = wholeDocument ? EditorState.create({ schema: state.schema, doc: state.doc, plugins: [collab({ clientID: name })] }) : null;
    /** The copy takes every step the state takes, so its unsent steps are the state's. */
    const follow = (transactions: readonly Transaction[]) => {
      if (!shadow) return;
      const tr = shadow.tr;
      for (const t of transactions) for (const step of t.steps) tr.step(step);
      if (tr.docChanged) shadow = shadow.apply(tr);
    };
    const peer: Peer = {
      name,
      state,
      edit(make: (state: EditorState) => Transaction) {
        const tr = filterDispatch(peer.state, make(peer.state));
        if (!tr) return;
        const applied = peer.state.applyTransaction(tr);
        if (peer.view) recordTransactions(peer.view, peer.state, applied);
        peer.state = applied.state;
        follow(applied.transactions);
      },
    };
    /** The state prosemirror-collab runs in, and taking in what it received. */
    const collabState = () => shadow ?? peer.state;
    const received = (incoming: Transaction) => {
      if (!shadow) {
        const applied = peer.state.applyTransaction(incoming);
        if (peer.view) recordTransactions(peer.view, peer.state, applied);
        peer.state = applied.state;
        return;
      }
      const next = shadow.apply(incoming);
      shadow = next;
      if (next.doc.eq(peer.state.doc)) return;
      // One step from 0 to the end, as y-prosemirror writes another peer's change.
      const before = peer.state;
      const tr = skipHistory(
        StateEffect.add(before.tr.replaceWith(0, before.doc.content.size, next.doc.content), remoteEffect.of(true), wroteAs.of(incoming.mapping)),
      );
      tr.setSelection(before.selection.map(tr.doc, changedMapping(tr)));
      const applied = before.applyTransaction(tr);
      if (peer.view) recordTransactions(peer.view, before, applied);
      peer.state = applied.state;
      // What plugins append to it is this peer's own, to send.
      follow(applied.transactions.slice(1));
    };
    return { peer, collabState, received };
  });

  const receive = ({ collabState, received }: (typeof members)[number]) => {
    const state = collabState();
    const version = getVersion(state);
    if (version === log.length) return;
    const missed = log.slice(version);
    const steps = missed.map((m) => Step.fromJSON(state.schema, m.step));
    // prosemirror-collab marks its own with a key it doesn't export: mark it as a binding does.
    received(
      StateEffect.add(
        receiveTransaction(
          state,
          steps,
          missed.map((m) => m.client),
        ),
        remoteEffect.of(true),
      ),
    );
  };

  /** Send each peer's steps in turn (an out-of-date peer first takes in the others'), then deliver everything to everyone. */
  const sync = () => {
    for (const member of members) {
      receive(member);
      const sendable = sendableSteps(member.collabState());
      if (sendable) for (const step of sendable.steps) log.push({ step: step.toJSON(), client: String(sendable.clientID) });
    }
    for (const member of members) receive(member);
  };

  return { peers: members.map((m) => m.peer), sync };
}
