import type { EditorState, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/*
 * A plugin's view that lasts as long as its editor has the plugin, and that commands and hooks reach
 * from the editor's view: CodeMirror's `ViewPlugin` and `view.plugin(p)`.
 */

/** One editor's instance, the state it last saw, and whether a plugin view holds it now. */
interface Live<V> {
  readonly value: V;
  seen: EditorState;
  held: boolean;
}

let liveIn: <V extends PluginView>(plugin: ViewPlugin<V>, view: EditorView) => Live<V> | undefined;

/**
 * The per-editor part of a plugin: `new Plugin({ view: completions.view })`. prosemirror-view remakes
 * every plugin view when an editor is reconfigured; the instance is kept through that, as
 * CodeMirror keeps a plugin's, and destroyed once the editor or the plugin is gone.
 */
export class ViewPlugin<V extends PluginView> {
  readonly #live = new WeakMap<EditorView, Live<V>>();

  constructor(private readonly create: (view: EditorView) => V) {}

  /** The plugin spec's `view`. */
  readonly view = (view: EditorView): PluginView => {
    let live = this.#live.get(view);
    if (live) {
      // Kept through a reconfigure: shown the state it missed.
      live.held = true;
      if (live.seen !== view.state) live.value.update?.(view, live.seen);
    } else this.#live.set(view, (live = { value: this.create(view), seen: view.state, held: true }));
    const kept = live;
    return {
      update: (view, prevState) => {
        kept.seen = view.state;
        kept.value.update?.(view, prevState);
      },
      destroy: () => {
        kept.held = false;
        // A reconfigure makes the plugin's view again before this runs.
        queueMicrotask(() => {
          if (kept.held || this.#live.get(view) !== kept) return;
          this.#live.delete(view);
          kept.value.destroy?.();
        });
      },
    };
  };

  static {
    liveIn = (plugin, view) => plugin.#live.get(view);
  }
}

/** `plugin`'s instance in `view`, or null where the editor hasn't the plugin: CodeMirror's `view.plugin(p)`. */
export function pluginViewOf<V extends PluginView>(view: EditorView, plugin: ViewPlugin<V>): V | null {
  const live = liveIn(plugin, view);
  return live?.held ? live.value : null;
}
