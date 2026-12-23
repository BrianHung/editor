import { basicSetup } from "@editor-components/basic";
import { Compartment, union, StateEffect } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test, describe } from "vitest";
import { type BookmarkMetadata, embed, type BookmarkFetcher } from "../src";
import { TextSelection } from "prosemirror-state";

describe("in a compartment", () => {
  const flush = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  test("a bookmark lookup survives embed reconfiguration", async () => {
    // a bookmark lookup under way survives its embed extension being reconfigured in a compartment (new options object, same fetch)
    const lookups: { signal: AbortSignal; answer: (meta: BookmarkMetadata | null) => void }[] = [];
    const fetchBookmark: BookmarkFetcher = (_url, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        lookups.push({ signal, answer: resolve });
      });
    const slot = Compartment.define("slot");
    const { view, destroy } = setup(union(basicSetup(), slot.of(embed({ fetchBookmark }))), ({ doc, p }) => doc(p()));
    embed.insertBookmark("https://example.com/")(view.state, view.dispatch);
    expect(lookups).toHaveLength(1);
    // A host re-rendering with `embed({ fetchBookmark })` again (say, a `paste` option changed).
    view.dispatch(StateEffect.add(view.state.tr, slot.reconfigure(embed({ fetchBookmark, paste: "link" }))));
    await flush();
    // Either the first lookup goes on, or the reconfigured plugin asks again: the card must fill in.
    const live = lookups.filter((l) => !l.signal.aborted);
    expect(live).toHaveLength(1);
    live[0]?.answer({ title: "Example" });
    await flush();
    expect(view.state.doc.firstChild!.attrs.title).toBe("Example");
    destroy();
  });
});

describe("inserted before a copy", () => {
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  test("a bookmark before a failed copy is looked up", async () => {
    // a bookmark put in just before another of the same link whose lookup failed is looked up, as one put in after it is
    const asked: number[] = [];
    const { view, destroy } = setup(
      union(basicSetup(), embed({ fetchBookmark: () => (asked.push(1), Promise.reject(new Error("offline"))) })),
      // A bookmark never looked up (no title slot), and a line after it.
      '<figure data-node="bookmark" data-url="https://example.com/"><a href="https://example.com/"><span data-slot="bookmark-url">https://example.com/</span></a><figcaption></figcaption></figure><p></p>',
    );
    const bookmark = () => view.state.schema.nodes.bookmark!.create({ url: "https://example.com/" });
    expect(view.state.doc.firstChild!.attrs.title).toBeNull();
    // After it: asked.
    view.dispatch(view.state.tr.insert(view.state.doc.firstChild!.nodeSize, bookmark()));
    await flush();
    expect(asked).toHaveLength(1);
    // Before it: asked too, though the new block maps back onto the old one.
    view.dispatch(view.state.tr.insert(0, bookmark()));
    await flush();
    expect(asked).toHaveLength(2);
    destroy();
  });
});

describe("reconfigured", () => {
  test("a bookmark lookup survives a plugin change", async () => {
    // a bookmark lookup under way survives the editor's plugins changing (a compartment reconfigured), as an upload does
    const lookups: { signal: AbortSignal; answer: (meta: BookmarkMetadata | null) => void }[] = [];
    const { view, destroy } = setup(
      union(
        basicSetup(),
        embed({
          // A lookup that stops when its signal aborts, as fetch does.
          fetchBookmark: (_url, signal) =>
            new Promise((resolve, reject) => {
              signal.addEventListener("abort", () => reject(signal.reason), { once: true });
              lookups.push({ signal, answer: resolve });
            }),
        }),
      ),
      ({ doc, p }) => doc(p()),
    );
    embed.insertBookmark("https://example.com/")(view.state, view.dispatch);
    expect(lookups).toHaveLength(1);
    view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins] }));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    // Either the lookup goes on, or it is asked again; the card must still fill in.
    expect(lookups.filter((l) => !l.signal.aborted)).toHaveLength(1);
    lookups.find((l) => !l.signal.aborted)?.answer({ title: "Example" });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(view.state.doc.firstChild!.attrs.title).toBe("Example");
    destroy();
  });
});

describe("fetched again", () => {
  test("caption typing doesn't refetch a failed bookmark", async () => {
    // typing in the caption of a bookmark whose lookup failed doesn't look its link up again on every keystroke
    const asked: string[] = [];
    const { view, destroy } = setup(
      union(
        basicSetup(),
        embed({
          fetchBookmark: (url) => {
            asked.push(url);
            return Promise.reject(new Error("offline"));
          },
        }),
      ),
      ({ doc, p }) => doc(p()),
    );
    embed.insertBookmark("https://example.com/")(view.state, view.dispatch);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(asked).toHaveLength(1);
    // Type three letters in its caption.
    for (const ch of "abc") {
      const end = view.state.doc.firstChild!.nodeSize - 1;
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)).insertText(ch));
      for (let i = 0; i < 5; i++) await Promise.resolve();
    }
    expect(view.state.doc.firstChild!.textContent).toBe("abc");
    expect(asked).toHaveLength(1);
    destroy();
  });
});
