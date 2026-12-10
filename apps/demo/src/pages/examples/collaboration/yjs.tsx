import { defineYjsCursors } from "@editor-components/collaboration/yjs";
import { defineKeymap, definePlugin, parseContent, Priority, remoteTransactions, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineFile, defineImage, defineMediaUpload, defineUploadPresence, type UploadPresence, type UploadPresenceEntry } from "@editor-components/media";
import { defineImageViews } from "@editor-components/media/react";
import type { Plugin } from "prosemirror-state";
import { useState } from "react";
import { prosemirrorToYXmlFragment, redoCommand, undoCommand, ySyncPlugin, ySyncPluginKey, yUndoPlugin } from "y-prosemirror";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";
import { defineFileBlock } from "@/components/ui/file-block";
import { connection, type Person, Peers, people, SEED } from "./shared/peers";
import { upload } from "./shared/upload";

/**
 * One person's copy of the document, and their presence: who they are, where their cursor is, and
 * what they are uploading. `online` says whether it can hear the others' presence.
 */
function replica(person: Person) {
  const doc = new Y.Doc();
  return { person, doc, awareness: new Awareness(doc), fragment: doc.getXmlFragment("prosemirror"), online: false };
}
type Replica = ReturnType<typeof replica>;

/**
 * A network in memory. A replica that joins catches up with the others and they with it; while it is
 * in, each change it makes reaches them a moment later (as a network's would: never while the
 * editor that made it is still drawing it). Leaving takes its cursor away.
 */
function room() {
  const online = new Set<Replica>();
  const others = (me: Replica) => [...online].filter((r) => r !== me);
  return (me: Replica) => {
    const send = (update: Uint8Array, origin: unknown) => {
      if (origin !== online) for (const other of others(me)) queueMicrotask(() => Y.applyUpdate(other.doc, update, online));
    };
    const sendPresence = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin === online) return;
      const update = encodeAwarenessUpdate(me.awareness, [...added, ...updated, ...removed]);
      for (const other of others(me)) queueMicrotask(() => applyAwarenessUpdate(other.awareness, update, online));
    };
    online.add(me);
    me.online = true;
    me.awareness.setLocalState(me.awareness.getLocalState());
    for (const other of others(me)) {
      Y.applyUpdate(other.doc, Y.encodeStateAsUpdate(me.doc, Y.encodeStateVector(other.doc)), online);
      Y.applyUpdate(me.doc, Y.encodeStateAsUpdate(other.doc, Y.encodeStateVector(me.doc)), online);
      applyAwarenessUpdate(other.awareness, encodeAwarenessUpdate(me.awareness, [me.doc.clientID]), online);
      applyAwarenessUpdate(me.awareness, encodeAwarenessUpdate(other.awareness, [other.doc.clientID]), online);
    }
    me.doc.on("update", send);
    me.awareness.on("update", sendPresence);
    return () => {
      // Offline before the others' presence goes: it went with the network, not with them.
      me.online = false;
      me.doc.off("update", send);
      me.awareness.off("update", sendPresence);
      for (const other of others(me)) {
        removeAwarenessStates(other.awareness, [me.doc.clientID], online);
        removeAwarenessStates(me.awareness, [other.doc.clientID], online);
      }
      online.delete(me);
    };
  };
}

const isUploadEntry = (value: unknown): value is UploadPresenceEntry =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  "status" in value &&
  (value.status === "uploading" || value.status === "failed");

/**
 * Uploads under way in the awareness: this replica's in its `uploads` field, every other one's read
 * back while it is online. An awareness drops a replica's state when it leaves or goes quiet for 30
 * seconds, and its uploads with it: the other editor then says they didn't finish.
 */
function awarenessUploads(r: Replica): UploadPresence {
  return {
    publish: (uploads) => r.awareness.setLocalStateField("uploads", uploads),
    read() {
      if (!r.online) return null;
      const uploads: UploadPresenceEntry[] = [];
      r.awareness.getStates().forEach((state, clientId) => {
        const theirs: unknown = state.uploads;
        if (clientId !== r.awareness.clientID && Array.isArray(theirs)) uploads.push(...theirs.filter(isUploadEntry));
      });
      return uploads;
    },
    subscribe(changed) {
      r.awareness.on("change", changed);
      return () => r.awareness.off("change", changed);
    },
  };
}

/**
 * y-prosemirror in an editor: the document is the replica's, cursors come from its awareness
 * (`defineYjsCursors`), and undo takes back only this person's changes. The plugins are made once,
 * so turning the connection off and on keeps their state. `seed` is HTML for a replica that starts
 * with the document. Images and files paste in and upload, and the other editor follows the upload
 * through the awareness (`awarenessUploads`).
 */
function yjs(r: Replica, seed?: string) {
  let plugins: Plugin[] | undefined;
  return union(
    defineBasicExtension(),
    defineImage(),
    defineImageViews(),
    defineFile(),
    defineFileBlock(),
    defineMediaUpload(upload),
    defineUploadPresence(awarenessUploads(r)),
    definePlugin(({ schema }) => {
      if (seed && r.fragment.length === 0) prosemirrorToYXmlFragment(parseContent(schema, seed), r.fragment);
      plugins ??= [ySyncPlugin(r.fragment), yUndoPlugin()];
      return plugins;
    }),
    // Another peer's edits come in as y-sync transactions that started the change.
    remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true),
    defineYjsCursors({ awareness: r.awareness, user: r.person }),
    withPriority(defineKeymap({ "Mod-z": undoCommand, "Mod-y": redoCommand, "Mod-Shift-z": redoCommand }), Priority.high),
  );
}

export function YjsDemo() {
  const [peers] = useState(() => {
    const join = room();
    const [ada, grace] = [replica(people[0]), replica(people[1])];
    return [
      { binding: yjs(ada, SEED), connect: connection(join, ada) },
      { binding: yjs(grace), connect: connection(join, grace) },
    ] as const;
  });
  return <Peers label="Yjs" peers={peers} />;
}
