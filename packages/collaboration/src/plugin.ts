import {
  skipHistory,
  addEffects,
  changedMapping,
  defineEffect,
  definePlugin,
  effectOf,
  type Extension,
  onEffect,
  pluginViewOf,
  union,
  ViewPlugin,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { samePeople } from "./internal";
import { Activity, type CollaboratorIdentity, createCaret, selectionAttrs } from "./caret";

/**
 * Another person in the document. `anchor` and `head` are positions in this editor's document,
 * resolved by the app or an adapter; without them they are here, but their cursor isn't in this
 * document (their editor isn't focused).
 */
export interface Collaborator extends CollaboratorIdentity {
  anchor?: number | undefined;
  head?: number | undefined;
}

/** Options for `defineCollaborationCursors`. */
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
const replaceCollaborators = defineEffect<{ collaborators: readonly Collaborator[]; moved: readonly string[] }>({
  set: true,
  map: ({ collaborators, moved }, mapping) => ({
    collaborators: collaborators.map((c) => (hasCursor(c) ? { ...c, anchor: mapping.map(c.anchor), head: mapping.map(c.head) } : c)),
    moved,
  }),
});

/** A position inside the document, for one an app resolved against a document a moment older. */
const clamp = (doc: Node, pos: number) => Math.max(0, Math.min(pos, doc.content.size));

function decorate(doc: Node, collaborators: readonly Collaborator[], caret: (view: EditorView, identity: CollaboratorIdentity) => HTMLElement): DecorationSet {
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
        Decoration.inline(Math.min(c.anchor, c.head), Math.max(c.anchor, c.head), selectionAttrs(identity), {
          inclusiveStart: false,
          inclusiveEnd: true,
        }),
      );
    }
  }
  return DecorationSet.create(doc, decorations);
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

/** Options for `collaborationCursors`. */
interface CollaborationCursorsPluginOptions {
  /** The people here when the editor starts. */
  collaborators?: readonly Collaborator[] | undefined;
  /** How long a caret's name stays, for an editor's own `Activity`. */
  idleAfter?: number | undefined;
  /** An adapter's activity, shared by every editor on its awareness, which also marks the carets it draws itself. */
  activity?: Activity | undefined;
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

/** The cursors plugin, and what tells each editor's carets who moved. */
export function collaborationCursors({ collaborators: initial = NONE, idleAfter, activity }: CollaborationCursorsPluginOptions = {}): Extension<never, never> {
  const cursors = new ViewPlugin((view) => new Cursors(view, activity ?? new Activity(idleAfter)));
  const caret = (view: EditorView, identity: CollaboratorIdentity) =>
    pluginViewOf(view, cursors)?.activity.caret(identity, view.dom.ownerDocument) ?? createCaret(identity, { ownerDocument: view.dom.ownerDocument });
  const plugin = new Plugin<PluginState>({
    key,
    state: {
      init: (_, { doc }) => {
        const collaborators = initial.map((c) => (hasCursor(c) ? { ...c, anchor: clamp(doc, c.anchor), head: clamp(doc, c.head) } : c));
        return { collaborators, decorations: decorate(doc, collaborators, caret) };
      },
      apply(tr: Transaction, prev: PluginState): PluginState {
        const next = effectOf(tr, replaceCollaborators);
        if (next) return { collaborators: next.collaborators, decorations: decorate(tr.doc, next.collaborators, caret) };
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
  return union(
    definePlugin(plugin),
    onEffect(replaceCollaborators, ({ moved }, { view }) => {
      const activity = pluginViewOf(view, cursors)?.activity;
      for (const id of moved) activity?.touch(id);
    }),
  );
}

/**
 * Other people's cursors and selections as decorations, from `setCollaborators` or an adapter
 * (`/yjs`, `/loro`, `/automerge`).
 */
export const defineCollaborationCursors: (options?: CollaborationCursorsOptions) => Extension<never, never> = collaborationCursors;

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
      dispatch(skipHistory(addEffects(state.tr, replaceCollaborators.of({ collaborators: placed, moved }))));
    }
    return true;
  };
}

/** Who else is here, with their cursors mapped through every change since they were set; null without the extension. */
export function collaboratorsOf(state: EditorState): readonly Collaborator[] | null {
  return key.getState(state)?.collaborators ?? null;
}
