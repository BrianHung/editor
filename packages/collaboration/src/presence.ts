import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Activity } from "./caret";
import { type Collaborator, setCollaborators } from "./plugin";

/**
 * Keeps `collaboratorsOf(state)` in step with a binding's presence: `read` gives who is here, and
 * `subscribe` calls back when that may have changed. The update goes out after the current one
 * finishes (a presence store may change while the editor is drawing).
 */
export function presencePlugin(
  activity: Activity,
  read: (view: EditorView) => readonly Collaborator[],
  subscribe: (view: EditorView, changed: () => void) => () => void,
): Plugin {
  return new Plugin({
    view(view) {
      let queued = false;
      let gone = false;
      const changed = () => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          if (gone || view.isDestroyed) return;
          const next = read(view);
          for (const c of next) activity.seen(c.id);
          setCollaborators(next)(view.state, view.dispatch);
        });
      };
      const unsubscribe = subscribe(view, changed);
      changed();
      return {
        destroy() {
          gone = true;
          unsubscribe();
        },
      };
    },
  });
}
