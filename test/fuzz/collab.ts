import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { defineBasicExtension } from "@editor-components/basic";
import { addComment, defineComments } from "@editor-components/comments";
import { defineBlockIds } from "@editor-components/block-ids";
import { defineAutomergeSync } from "@editor-components/collaboration/automerge";
import { defineLoroSync } from "@editor-components/collaboration/loro";
import { defineYjsPositions, defineYjsSync } from "@editor-components/collaboration/yjs";
import { withNodeMarks } from "@editor-components/core/binding";
import {
  bookkeeping,
  createState,
  directEdit,
  skipHistory,
  defineMarks,
  defineMode,
  indent,
  modeOf,
  outdent,
  setMode,
  deleteBackward,
  enter,
  defineNodes,
  definePlugin,
  dispatchTransaction,
  type Extension,
  parseContent,
  toggleMark,
  undo,
  redo,
  union,
} from "@editor-components/core";
import { defineBaseKeymap } from "@editor-components/extensions/base-keymap";
import { defineHistory } from "@editor-components/extensions/history";
import { acceptAllChanges, defineSuggestions, rejectAllChanges } from "@editor-components/review";
import { LoroDoc } from "loro-crdt";
import {
  type LoroDocType,
  createNodeFromLoroObj,
  LoroUndoPlugin,
  ROOT_DOC_KEY,
  redo as loroRedo,
  undo as loroUndo,
  updateLoroToPmState,
} from "loro-prosemirror";
import type { Node, Slice } from "prosemirror-model";
import { type Command, EditorState, Selection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { prosemirrorToYXmlFragment, redoCommand, undoCommand, yUndoPlugin, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as Y from "yjs";
import { type Action, numbers, random } from "./kit";
import { checkComments, checkIds, checkValid, difference } from "./page";

/** Each peer types only its own letter, so whose text is whose can be counted. */
const LETTERS = ["a", "b", "c"];
const START = "<p>One two</p><ul><li><p>Three</p></li></ul><p>Four</p>";

/** A peer: its view, its undo and redo, and the updates it has made that the network hasn't taken yet. */
interface Peer {
  view: EditorView;
  undo: Command;
  redo: Command;
  /** Takes what this peer has made since the last call, to send. */
  take(): unknown[];
  /** Applies an update another peer made. */
  receive(update: unknown): void;
  /** The document this peer's replica holds, as its binding would draw it. */
  held(): Node;
  destroy(): void;
}

/** A way to share one document: makes `count` peers of it. */
export interface Binding {
  name: string;
  /** Whether its peers have the page's features that merge: flat lists, suggestions and comments. */
  page?: boolean;
  /** Whether peers split, join and format across blocks: false where the binding can't keep up with that. */
  blocks?: boolean;
  peers(count: number): Peer[];
}

function viewOf(extension: Extension, content: Node | string) {
  const place = document.createElement("div");
  document.body.append(place);
  const view = new EditorView(place, { state: createState(extension, { content }), dispatchTransaction });
  return { view, destroy: () => (view.destroy(), place.remove()) };
}

/** The page's features that merge, beside text: flat lists with plain items, suggestions, and each peer's comments. */
const pageFeatures = () => union(defineBasicExtension({ lists: "flat" }), defineMode(), defineSuggestions(), defineComments());
/** A toggle holding a line and an item, which outdenting the line leaves a plain item. */
const PAGE_START = '<p>One two</p><div data-list-kind="toggle"><p>Three</p><p>Body</p><div data-list-kind="bullet"><p>Deep</p></div></div><p>Four</p>';

/** Yjs, its peers' editors made with `extension`, from `start`. */
const yjsWith = (name: string, extension: () => Extension, start: string, page = false): Binding => ({
  name,
  page,
  peers(count) {
    const schema = createState(extension()).schema;
    const seed = new Y.Doc();
    prosemirrorToYXmlFragment(parseContent(schema, start), seed.getXmlFragment("pm"));
    const state = Y.encodeStateAsUpdate(seed);
    return Array.from({ length: count }, () => {
      const doc = new Y.Doc();
      Y.applyUpdate(doc, state, "remote");
      const out: Uint8Array[] = [];
      doc.on("update", (update: Uint8Array, origin: unknown) => origin !== "remote" && out.push(update));
      const { view, destroy } = viewOf(union(extension(), defineYjsSync(doc.getXmlFragment("pm")), definePlugin(yUndoPlugin()), defineYjsPositions()), start);
      return {
        view,
        undo: undoCommand,
        redo: redoCommand,
        take: () => out.splice(0),
        receive: (update) => Y.applyUpdate(doc, update as Uint8Array, "remote"),
        // y-prosemirror draws an empty fragment as the document's least content.
        held: () => {
          const node = withNodeMarks(yXmlFragmentToProseMirrorRootNode(doc.getXmlFragment("pm"), view.state.schema));
          return node.type.createAndFill(node.attrs, node.content) ?? node;
        },
        destroy,
      };
    });
  },
});

export const yjs = yjsWith("Yjs", () => union(defineBasicExtension(), defineBlockIds()), START);
export const yjsPage = yjsWith("Yjs page", () => union(pageFeatures(), defineBlockIds()), PAGE_START, true);

/** Loro, its peers' editors made with `extension`, from `start`. */
const loroWith = (name: string, extension: () => Extension, start: string, page = false): Binding => ({
  name,
  page,
  peers(count) {
    const schema = createState(extension()).schema;
    const seed: LoroDocType = new LoroDoc();
    updateLoroToPmState(seed, new Map(), EditorState.create({ doc: parseContent(schema, start) }));
    const state = seed.export({ mode: "snapshot" });
    return Array.from({ length: count }, (_, i) => {
      const doc: LoroDocType = new LoroDoc();
      doc.setPeerId(BigInt(i + 1));
      doc.import(state);
      const out: Uint8Array[] = [];
      const stop = doc.subscribeLocalUpdates((update) => void out.push(update));
      // No block ids: the ids a Loro undo's append gives back stay in the editor (loro-prosemirror
      // writes nothing while it undoes, and a later write would be a new undo step, ending the redo).
      const { view, destroy } = viewOf(union(extension(), defineLoroSync({ doc }), definePlugin(LoroUndoPlugin({ doc }))), start);
      return {
        view,
        undo: (state, dispatch) => loroUndo(state, dispatch ?? (() => {})),
        redo: (state, dispatch) => loroRedo(state, dispatch ?? (() => {})),
        take: () => out.splice(0),
        receive: (update) => void doc.import(update as Uint8Array),
        held: () => withNodeMarks(createNodeFromLoroObj(view.state.schema, doc.getMap(ROOT_DOC_KEY), new Map())),
        destroy: () => (stop(), destroy()),
      };
    });
  },
});

export const loro = loroWith("Loro", () => defineBasicExtension(), START);
export const loroPage = loroWith("Loro page", pageFeatures, PAGE_START, true);

type Text = { text: string };
const PATH = ["text"];

/** An Automerge document behind the part of a `DocHandle` the binding uses; what it changes here goes out as changes. */
function replica(start: A.Doc<Text>) {
  let doc = A.clone(start);
  const listeners = new Set<Parameters<DocHandle<Text>["on"]>[1]>();
  const out: A.Change[][] = [];
  const commit = (next: A.Doc<Text>, patches: A.Patch[], patchInfo: A.PatchInfo<Text> | undefined) => {
    doc = next;
    if (patches.length && patchInfo) for (const listener of listeners) listener({ handle, doc, patches, patchInfo });
  };
  const handle: DocHandle<Text> = {
    doc: () => doc,
    change(fn) {
      const before = doc;
      let patches: A.Patch[] = [];
      let info: A.PatchInfo<Text> | undefined;
      const next = A.change(doc, { patchCallback: (p, i) => ((patches = p), (info = i)) }, fn);
      commit(next, patches, info);
      out.push(A.getChanges(before, next));
    },
    on: (_event, listener) => void listeners.add(listener),
    off: (_event, listener) => void listeners.delete(listener),
  };
  const receive = (changes: A.Change[]) => {
    let patches: A.Patch[] = [];
    let info: A.PatchInfo<Text> | undefined;
    const [next] = A.applyChanges(doc, changes, { patchCallback: (p, i) => ((patches = p), (info = i)) });
    commit(next, patches, info);
  };
  return { handle, receive, take: () => out.splice(0), held: () => pmDocFromSpans(basicSchemaAdapter, A.spans(doc, PATH)) };
}

export const automerge: Binding = {
  name: "Automerge",
  // @automerge/prosemirror 0.2.0 can't write an edit across blocks: its syncPlugin throws on a delete
  // from a paragraph into a list item (RangeError: Position out of range), holds a list item split
  // in two paragraphs as one, and writes a mark across blocks as an invalid list. (What it draws of
  // another peer's change, defineAutomergeSync checks against the replica.)
  blocks: false,
  peers(count) {
    const { schema } = basicSchemaAdapter;
    const seed = schema.node("doc", null, [
      schema.node("paragraph", null, [schema.text("One two")]),
      schema.node("bullet_list", null, [schema.node("list_item", null, [schema.node("paragraph", null, [schema.text("Three")])])]),
      schema.node("paragraph", null, [schema.text("Four")]),
    ]);
    const start = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, PATH, pmNodeToSpans(basicSchemaAdapter, seed)));
    // As each peer loads it, so the peers' blocks start with the attributes the adapter gives them.
    const content = pmDocFromSpans(basicSchemaAdapter, A.spans(start, PATH));
    const { nodes, marks } = schema.spec;
    return Array.from({ length: count }, () => {
      const { handle, receive, take, held } = replica(start);
      const { view, destroy } = viewOf(
        union(
          defineNodes(nodes),
          defineMarks(marks),
          defineHistory(),
          defineBaseKeymap(),
          defineAutomergeSync({ handle, path: PATH, adapter: basicSchemaAdapter }),
        ),
        content,
      );
      return { view, undo, redo, take, receive: (changes) => receive(changes as A.Change[]), held, destroy };
    });
  },
};

const KINDS: [string, number][] = [
  ["type", 10],
  ["enter", 3],
  ["delete", 4],
  ["bold", 2],
  ["undo", 4],
  ["redo", 2],
  ["flip", 2],
  ["move", 2],
  ["bookkeep", 2],
  ["send", 6],
  ["deliver", 8],
];

/** The page's own: a line outdented or indented, a peer's mode flipped, its suggestions settled, a comment added. */
const PAGE_KINDS: [string, number][] = [...KINDS, ["outdent", 4], ["indent", 2], ["mode", 3], ["settle", 2], ["comment", 3]];

/** Actions for `count` peers: each carries which peer acts (or which message is delivered) in its first number. */
export function generateCollab(seed: number, steps = 40, kinds = KINDS): Action[] {
  const next = random(seed);
  const total = kinds.reduce((sum, [, weight]) => sum + weight, 0);
  return Array.from({ length: 1 + Math.floor(next() * steps) }, () => {
    let roll = next() * total;
    const kind = kinds.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? "type";
    return { kind, at: numbers(next, 4) };
  });
}

/** Actions for peers with the page's features. */
export const generatePageCollab = (seed: number) => generateCollab(seed, 40, PAGE_KINDS);

/** Lets the bindings' asynchronous work run: Loro tells of an import after it. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** How many of `letter` the document has. */
const countOf = (doc: Node, letter: string) => doc.textContent.split(letter).length - 1;

/** How many textblocks `doc` has. */
function textblocks(doc: Node): number {
  let count = 0;
  doc.descendants((node) => void (node.isTextblock && count++));
  return count;
}

/** The lines of `content` among `tags`, the ones bookkeeping wrote (`z<n>z`, which no peer types). */
const tagsIn = (content: Node | Slice, tags: ReadonlySet<string>) =>
  new Set(
    content.content
      .textBetween(0, content.content.size, "\n")
      .split("\n")
      .filter((line) => tags.has(line)),
  );

/**
 * Runs `actions` on `count` peers joined through `binding`: each edits on its own copy, sends what it
 * made, and messages arrive in any order. Throws when an undo takes away another peer's text, or
 * when, everything delivered, the peers' documents differ.
 */
export async function executeCollab(binding: Binding, count: number, actions: Action[]) {
  const peers = binding.peers(count);
  // The tags each peer moved out of the page, which its undo and redo must never bring back.
  const movedOut = peers.map(() => new Set<string>());
  // The tags bookkeeping wrote: a line a peer has since edited (deleted a digit of) is no tag.
  const written = new Set<string>();
  // Messages sent and not yet delivered: to whom, and what.
  const network: { to: number; update: unknown }[] = [];
  const send = (from: number) => {
    for (const update of peers[from]!.take()) for (let to = 0; to < count; to++) if (to !== from) network.push({ to, update });
  };
  try {
    await settle();
    // The peers that start empty receive the page.
    for (let from = 0; from < count; from++) send(from);
    while (network.length) {
      const { to, update } = network.shift()!;
      peers[to]!.receive(update);
    }
    await settle();
    for (const [index, { kind, at }] of actions.entries()) {
      const [a = 0, b = 0, c = 0] = at;
      const who = Math.floor(a * count);
      const peer = peers[who]!;
      const { view } = peer;
      const { doc } = view.state;
      const pos = (n: number) => Selection.near(doc.resolve(Math.floor(n * (doc.content.size + 1)))).from;
      const inBlocks = binding.blocks !== false;
      try {
        switch (kind) {
          case "type": {
            const at = pos(b);
            if (doc.resolve(at).parent.inlineContent) view.dispatch(view.state.tr.insertText(LETTERS[who]!.repeat(1 + Math.floor(c * 3)), at));
            break;
          }
          case "enter":
            if (!inBlocks) break;
            view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(pos(b)))));
            (c < 0.5 ? enter : deleteBackward)(view.state, view.dispatch, view);
            break;
          case "delete": {
            let [from, to] = [pos(b), pos(c)].sort((x, y) => x - y) as [number, number];
            if (!inBlocks) to = Math.min(to, doc.resolve(from).end());
            if (from < to) view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))).deleteSelection());
            break;
          }
          case "bold": {
            let [from, to] = [pos(b), pos(c)].sort((x, y) => x - y) as [number, number];
            if (!inBlocks) to = Math.min(to, doc.resolve(from).end());
            view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(from!), doc.resolve(to!))));
            const strong = view.state.schema.marks.strong;
            if (strong) toggleMark(strong)(view.state, view.dispatch, view);
            break;
          }
          case "undo":
          case "redo": {
            const others = LETTERS.slice(0, count).filter((_, i) => i !== who);
            const was = view.state.doc;
            const before = others.map((letter) => countOf(was, letter));
            const tagged = tagsIn(was, written);
            (kind === "undo" ? peer.undo : peer.redo)(view.state, view.dispatch, view);
            await settle();
            const after = others.map((letter) => countOf(view.state.doc, letter));
            const tags = tagsIn(view.state.doc, written);
            // An undo takes back this peer's own edits: another's text can come back (this peer had deleted it), never go.
            if (kind === "undo" && after.some((n, i) => n < before[i]!))
              throw new Error(`peer ${who}'s undo took away another peer's text: ${others.join(",")} ${before} -> ${after}\n${view.state.doc}`);
            // Nor bookkeeping, which no history holds, unless it goes with a block the undo took away
            // (Loro undoes a split by taking away the block it made). A redo may: a deletion redone
            // over the range it took takes what was written there since.
            const joined = textblocks(view.state.doc) < textblocks(was);
            const unkept = [...tagged].filter((tag) => !tags.has(tag));
            if (kind === "undo" && unkept.length && !joined) throw new Error(`peer ${who}'s undo took back bookkeeping: ${unkept}\n${view.state.doc}`);
            // And what this peer moved to another page stays there, unless it was the half of a split
            // the undo joins back: a binding's undo of a split puts the text back where it was.
            const back = [...tags].filter((tag) => movedOut[who]!.has(tag) && !tagged.has(tag));
            if (back.length && !joined) throw new Error(`peer ${who}'s ${kind} brought back blocks it had moved out: ${back}\n${view.state.doc}`);
            break;
          }
          case "flip": {
            // An undo and its redo, nothing arriving between: the page reads as it did.
            const before = view.state.doc.textContent;
            if (!peer.undo(view.state, view.dispatch, view)) break;
            await settle();
            // prosemirror-history spends an undo whose edit a move took away on nothing, and keeps
            // no redo for it: the redo then is of the one before.
            if (view.state.doc.textContent === before) break;
            peer.redo(view.state, view.dispatch, view);
            await settle();
            if (view.state.doc.textContent !== before)
              throw new Error(
                `peer ${who}'s redo didn't put back what its undo took: ${JSON.stringify(before)} -> ${JSON.stringify(view.state.doc.textContent)}`,
              );
            break;
          }
          case "move": {
            // A top-level block moved to another page, as Move to does (`moveBlocksOut`): out of the history, never a suggestion.
            if (modeOf(view.state) !== "edit" || doc.childCount < 2) break;
            const $block = doc.resolve(pos(b));
            const from = $block.before(1);
            const to = $block.after(1);
            for (const tag of tagsIn(doc.slice(from, to), written)) movedOut[who]!.add(tag);
            view.dispatch(directEdit(skipHistory(view.state.tr.delete(from, to))));
            break;
          }
          case "bookkeep": {
            // A write the editor makes on its own (a block an upload resolves to): every mode lets it in
            // as it is, and no undo takes it back. At the end of the page, so that no edit of anyone's
            // own surrounds it, which an undo of that edit would take back with it, in any history.
            const { paragraph } = view.state.schema.nodes;
            written.add(`z${index}z`);
            view.dispatch(bookkeeping(view.state.tr.insert(doc.content.size, paragraph!.create(null, view.state.schema.text(`z${index}z`)))));
            break;
          }
          case "outdent":
          case "indent":
            if (!inBlocks) break;
            view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(pos(b)))));
            (kind === "outdent" ? outdent : indent)(view.state, view.dispatch, view);
            break;
          case "mode":
            setMode(modeOf(view.state) === "suggest" ? "edit" : "suggest")(view.state, view.dispatch);
            break;
          case "settle":
            (c < 0.5 ? acceptAllChanges : rejectAllChanges)(view.state, view.dispatch, view);
            break;
          case "comment": {
            const [from, to] = [pos(b), pos(c)].sort((x, y) => x - y) as [number, number];
            addComment(`c${index}`, { from, to })(view.state, view.dispatch);
            break;
          }
          case "send":
            send(who);
            break;
          case "deliver": {
            if (!network.length) break;
            const [message] = network.splice(Math.floor(b * network.length), 1);
            peers[message!.to]!.receive(message!.update);
            break;
          }
        }
        await settle();
        checkValid(view.state);
        if (binding.page) for (const other of peers) checkComments(other.view.state);
        // A merge can leave a repeated id (two peers restored one block at once), which the next edit
        // made here repairs, as block-ids' README says: what a peer's own edit leaves holds each once.
        if (kind !== "deliver" && view.state.doc !== doc) checkIds(view.state.doc);
      } catch (error) {
        throw new Error(`${binding.name}: action ${index} (${kind}, peer ${who}): ${error instanceof Error ? error.stack : error}`);
      }
    }
    // Everything sent and delivered, in the order the seed gives: every peer has the same page.
    for (let rounds = 0; rounds < 10; rounds++) {
      for (let from = 0; from < count; from++) send(from);
      if (!network.length) break;
      while (network.length) {
        const { to, update } = network.pop()!;
        peers[to]!.receive(update);
      }
      await settle();
    }
    // Each peer shows what its replica holds, and every peer the same. Each has its own schema: the documents compare as JSON.
    const json = (doc: Node) => JSON.stringify(doc.toJSON());
    for (const [i, { view, held }] of peers.entries())
      if (json(view.state.doc) !== json(held()))
        throw new Error(`${binding.name}: peer ${i} shows what its replica doesn't hold:\n${view.state.doc}\n${held()}\n${difference(view.state.doc, held())}`);
    const [first, ...rest] = peers.map((peer) => peer.view.state.doc);
    for (const [i, doc] of rest.entries())
      if (json(doc) !== json(first!))
        throw new Error(`${binding.name}: peer ${i + 1} doesn't converge with peer 0:\n${first}\n${doc}\n${difference(first!, doc)}`);
  } finally {
    for (const peer of peers) peer.destroy();
  }
}
