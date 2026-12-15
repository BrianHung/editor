import { defineBasicExtension } from "@editor-components/basic";
import { addEffects, defineCompartment, remoteEffect, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { defineImage, defineUploadPresence, type UploadPresence, type UploadPresenceEntry } from "../src";
import { mediaUploadAt } from "../src/placeholder";

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

function room(entries: UploadPresenceEntry[]) {
  const listeners = new Set<() => void>();
  const published: (readonly UploadPresenceEntry[])[] = [];
  const presence: UploadPresence = {
    publish: (uploads) => void published.push(uploads),
    read: () => entries,
    subscribe: (changed) => (listeners.add(changed), () => listeners.delete(changed)),
  };
  return { presence, listeners, published };
}

test("uploadPresence swapped in a compartment (a facet value, as `swap` allows) is the one heard and told", async () => {
  // The first room says another peer is uploading u1; the room swapped in says nobody is.
  const first = room([{ id: "u1", status: "uploading" }]);
  const second = room([]);
  const slot = defineCompartment();
  const { view, destroy } = setup(union(defineBasicExtension(), defineImage(), slot.of(defineUploadPresence(first.presence))), "<p></p>");
  await flush();
  const image = view.state.schema.nodes.image!.create({ upload: "u1", uploadName: "a.png" });
  view.dispatch(addEffects(view.state.tr.insert(0, image), remoteEffect.of(true)));
  expect(mediaUploadAt(view.state, 0)?.status).toBe("uploading");

  slot.swap(defineUploadPresence(second.presence))(view.state, view.dispatch);
  await flush();
  for (const listener of second.listeners) listener();
  await flush();
  expect(second.listeners.size).toBe(1);
  expect(mediaUploadAt(view.state, 0)?.status).toBe("stale");
  destroy();
});
