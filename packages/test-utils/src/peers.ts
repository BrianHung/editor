import { addEffects, createState, definePlugin, type Extension, filterDispatch, remote, union } from "@editor-components/core";
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";
import type { EditorState, Transaction } from "prosemirror-state";
import { Step } from "prosemirror-transform";

/** One person's copy of a shared document. */
export interface Peer {
  readonly name: string;
  state: EditorState;
  /** Make an edit here, as the person would: dispatched as a view does (through the dispatch filters), plugins append to it, and it waits to be sent. */
  edit(make: (state: EditorState) => Transaction): void;
}

/**
 * Peers editing one document through prosemirror-collab, the way a collaboration binding runs them:
 * each edits its own state, and `sync()` sends what each wrote to a central authority and hands it
 * to the others as remote transactions (`receiveTransaction`, with the `remote` effect), rebasing whatever they hadn't sent.
 * Edits made between two syncs are concurrent. Every peer starts from the same `content`.
 */
export function collabPeers(content: string | Record<string, unknown>, extensions: Record<string, Extension>) {
  // Steps travel as JSON, as over a network: each peer has its own schema.
  const log: { step: Record<string, unknown>; client: string }[] = [];
  const peers: Peer[] = Object.entries(extensions).map(([name, extension]) => {
    const peer: Peer = {
      name,
      state: createState(
        union(
          extension,
          definePlugin(() => collab({ clientID: name })),
        ),
        { content },
      ),
      edit(make) {
        const tr = filterDispatch(peer.state, make(peer.state));
        if (tr) peer.state = peer.state.apply(tr);
      },
    };
    return peer;
  });

  const receive = (peer: Peer) => {
    const version = getVersion(peer.state);
    if (version === log.length) return;
    const missed = log.slice(version);
    const steps = missed.map((m) => Step.fromJSON(peer.state.schema, m.step));
    // prosemirror-collab marks its own with a key it doesn't export: mark it as a binding does.
    peer.state = peer.state.apply(
      addEffects(
        receiveTransaction(
          peer.state,
          steps,
          missed.map((m) => m.client),
        ),
        remote.of(true),
      ),
    );
  };

  /** Send each peer's steps in turn (an out-of-date peer first takes in the others'), then deliver everything to everyone. */
  const sync = () => {
    for (const peer of peers) {
      receive(peer);
      const sendable = sendableSteps(peer.state);
      if (sendable) for (const step of sendable.steps) log.push({ step: step.toJSON(), client: String(sendable.clientID) });
    }
    for (const peer of peers) receive(peer);
  };

  return { peers, sync };
}
