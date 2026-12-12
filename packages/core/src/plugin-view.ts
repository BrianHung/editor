import type { EditorState, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/*
 * A plugin's view that lasts as long as its editor has the plugin, and that commands and hooks reach
 * from the editor's view: CodeMirror's `ViewPlugin` and `view.plugin(p)`.
 */

/** One editor's instance, the state it last saw, and how many of the plugin's views hold it. */
interface Live<V> {
  readonly value: V;
  seen: EditorState;
  held: number;
}

let liveIn: <V extends PluginView>(plugin: ViewPlugin<V>, view: EditorView) => Live<V> | null;

/**
 * The per-editor part of a plugin: `new Plugin({ view: completions.view })`. Its instance lives
 * while the editor's state has the plugin: made when first asked for, kept through a reconfigure,
 * as CodeMirror keeps a plugin's, and destroyed once the editor or the plugin is gone.
 */
export class ViewPlugin<V extends PluginView> {
  readonly #live = new WeakMap<EditorView, Live<V>>();

  constructor(private readonly create: (view: EditorView) => V) {}

  /** The plugin spec's `view`. */
  readonly view = (view: EditorView): PluginView => {
    const live = this.#live.get(view) ?? this.#make(view);
    live.held++;
    // Made before, or kept through a reconfigure: shown the state it missed.
    if (live.seen !== view.state) {
      const prev = live.seen;
      live.seen = view.state;
      live.value.update?.(view, prev);
    }
    return {
      update: (view, prevState) => {
        live.seen = view.state;
        live.value.update?.(view, prevState);
      },
      destroy: () => {
        live.held--;
        // A reconfigure makes the plugin's view again before this runs.
        queueMicrotask(() => {
          if (this.#live.get(view) !== live || live.held || (!view.isDestroyed && this.#in(view.state))) return;
          this.#live.delete(view);
          live.value.destroy?.();
        });
      },
    };
  };

  #in(state: EditorState): boolean {
    return state.plugins.some((plugin) => plugin.spec.view === this.view);
  }

  #make(view: EditorView): Live<V> {
    const live = { value: this.create(view), seen: view.state, held: 0 };
    this.#live.set(view, live);
    return live;
  }

  static {
    // One asked for before the plugin's view is made (a React part's layout effect runs first) is
    // made then. Not by `isDestroyed`: react-prosemirror's view says so before it mounts, and between
    // a StrictMode unmount and the remount that reuses it.
    liveIn = (plugin, view) => (plugin.#in(view.state) ? (plugin.#live.get(view) ?? plugin.#make(view)) : null);
  }
}

/** `plugin`'s instance in `view`, or null where the editor hasn't the plugin: CodeMirror's `view.plugin(p)`. */
export function pluginViewOf<V extends PluginView>(view: EditorView, plugin: ViewPlugin<V>): V | null {
  return liveIn(plugin, view)?.value ?? null;
}
