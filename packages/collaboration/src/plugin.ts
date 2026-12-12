import { addEffects, changedMapping, defineEffect, definePlugin, effectOf, type Extension } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { Activity, type CollaboratorIdentity, DEFAULT_IDLE_AFTER, selectionAttrs } from "./caret";

/**
 * Another person in the document. `anchor` and `head` are positions in this editor's document,
 * resolved by the app or an adapter; without them they are here, but their cursor isn't in this
 * document (their editor isn't focused).
 */
export interface Collaborator extends CollaboratorIdentity {
  anchor?: number;
  head?: number;
}

/** Options for `defineCollaborationCursors`. */
export interface CollaborationCursorsOptions {
  /** The people here when the editor starts. Later, `setCollaborators` replaces them. */
  collaborators?: readonly Collaborator[];
  /** How long, in ms, a caret's name stays after its person last moved or typed. Default 3000. */
  idleAfter?: number;
}

interface PluginState {
  collaborators: readonly Collaborator[];
  /** The people as `setCollaborators` last gave them: when it changes, those whose cursors moved show their names. */
  given: readonly Collaborator[];
  decorations: DecorationSet;
}

const key = new PluginKey<PluginState>("collaboration-cursors");
const NONE: readonly Collaborator[] = [];

/** Replaces who is here, with positions in the document of the transaction it is on. */
const replaceCollaborators = defineEffect<readonly Collaborator[]>({ set: true });

const hasCursor = (c: Collaborator): c is Collaborator & { anchor: number; head: number } => c.anchor != null && c.head != null;

/** A position inside the document, for one an app resolved against a document a moment older. */
const clamp = (doc: Node, pos: number) => Math.max(0, Math.min(pos, doc.content.size));

function decorate(doc: Node, collaborators: readonly Collaborator[], activity: (view: EditorView) => Activity): DecorationSet {
  const decorations: Decoration[] = [];
  for (const c of collaborators) {
    if (!hasCursor(c)) continue;
    const identity = { id: c.id, name: c.name, color: c.color };
    // A new key for each place, so the caret is drawn again where they moved and keeps its element otherwise.
    decorations.push(
      Decoration.widget(c.head, (view) => activity(view).caret(identity, view.dom.ownerDocument), {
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

/** Options for `collaborationPlugin`. */
interface CollaborationPluginOptions {
  /** The people here when the editor starts. */
  collaborators?: readonly Collaborator[];
  /** How long a caret's name stays, for an editor's own `Activity`. */
  idleAfter?: number;
  /** An adapter's activity, shared by every editor on its awareness, which also marks the carets it draws itself. */
  activity?: Activity;
}

/** The activity of each editor with the plugin. */
const activities = new WeakMap<EditorView, Activity>();

/**
 * The plugin. It is made once and shared by every editor made from the extension, so the timers
 * that mark carets idle are each editor's, made with its first caret or its plugin view.
 */
export function collaborationPlugin({ collaborators: initial = NONE, idleAfter, activity: shared }: CollaborationPluginOptions = {}): Plugin<PluginState> {
  const activityOf = (view: EditorView) => {
    let activity = activities.get(view);
    if (!activity) activities.set(view, (activity = shared ?? new Activity(idleAfter)));
    return activity;
  };
  return new Plugin<PluginState>({
    key,
    state: {
      init: (_, { doc }) => {
        const collaborators = initial.map((c) => (hasCursor(c) ? { ...c, anchor: clamp(doc, c.anchor), head: clamp(doc, c.head) } : c));
        return { collaborators, given: initial, decorations: decorate(doc, collaborators, activityOf) };
      },
      apply(tr: Transaction, prev: PluginState): PluginState {
        const next = effectOf(tr, replaceCollaborators);
        if (next) {
          const collaborators = next.map((c) => (hasCursor(c) ? { ...c, anchor: clamp(tr.doc, c.anchor), head: clamp(tr.doc, c.head) } : c));
          return { collaborators, given: next, decorations: decorate(tr.doc, collaborators, activityOf) };
        }
        if (!tr.docChanged) return prev;
        // Another edit moves the cursors with the text, as their own editors move them; a binding's
        // whole-document replace only where it changed something.
        const mapping = changedMapping(tr);
        const collaborators = prev.collaborators.map((c) => (hasCursor(c) ? { ...c, anchor: mapping.map(c.anchor), head: mapping.map(c.head) } : c));
        return { collaborators, given: prev.given, decorations: prev.decorations.map(mapping, tr.doc) };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view(view: EditorView) {
      const activity = activityOf(view);
      const detach = activity.attach();
      for (const c of key.getState(view.state)?.collaborators ?? NONE) activity.seen(c.id);
      return {
        update(view, prevState) {
          const now = key.getState(view.state);
          const before = key.getState(prevState);
          if (!now || now === before) return;
          if (before && now.given !== before.given) for (const id of movedBetween(before.collaborators, now.collaborators)) activity.touch(id);
          if (before && before.collaborators !== now.collaborators) {
            const here = new Set(now.collaborators.map((c) => c.id));
            for (const c of before.collaborators) if (!here.has(c.id)) activity.forget(c.id);
          }
        },
        destroy() {
          detach();
          activities.delete(view);
        },
      };
    },
  });
}

/**
 * Other people's cursors and selections, drawn as decorations: a caret in each person's color with
 * their name, and their selection highlighted. Give it people with positions in this document
 * (`setCollaborators`), or use an adapter that does: `@editor-components/collaboration/yjs`,
 * `/loro` or `/automerge`. It never changes the document.
 *
 * ```ts
 * union(defineBasicExtension(), defineCollaborationCursors());
 * setCollaborators([{ id: "ada", name: "Ada", color: "#2383e2", anchor: 5, head: 5 }])(view.state, view.dispatch);
 * ```
 */
export function defineCollaborationCursors({ collaborators, idleAfter = DEFAULT_IDLE_AFTER }: CollaborationCursorsOptions = {}): Extension {
  return definePlugin(collaborationPlugin({ collaborators, idleAfter }));
}

/**
 * Replaces who is here and where their cursors are, with positions in the current document. Only
 * the cursors redraw: no document change, and nothing for undo. Positions past the end are clamped.
 */
export function setCollaborators(collaborators: readonly Collaborator[]): Command {
  return (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(addEffects(state.tr, replaceCollaborators.of(collaborators)).setMeta("addToHistory", false));
    return true;
  };
}

/** Who else is here, with their cursors mapped through every change since they were set; null without the extension. */
export function collaboratorsOf(state: EditorState): readonly Collaborator[] | null {
  return key.getState(state)?.collaborators ?? null;
}
