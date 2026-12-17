import type { EditorState, Plugin, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** One editor's instance, the state it last saw, and how many of the plugin's views hold it. */
interface Live<V> {
  readonly value: V;
  seen: EditorState;
  held: number;
}

/**
 * A plugin's view that lives as long as its editor has the plugin, and that code holding the view
 * reaches with `get`, as CodeMirror's `ViewPlugin`: `new Plugin({ view: completions.view })`.
 */
// prosemirror-view destroys plugin views on any change to the state's plugins as well as on
// `view.destroy()`, and can't tell the two apart, so the instance is destroyed a microtask later,
// once it is clear the editor no longer has the plugin.
export class ViewPlugin<V extends PluginView> {
  /** Each editor's instance; null once it went with its editor, until the editor makes the plugin's view again. */
  private readonly live = new WeakMap<EditorView, Live<V> | null>();
  /** Whether each list of plugins seen has this one. */
  private readonly lists = new WeakMap<readonly Plugin[], boolean>();

  constructor(private readonly create: (view: EditorView) => V) {}

  /** The plugin spec's `view`. */
  readonly view = (view: EditorView): PluginView => {
    const live = this.live.get(view) ?? this.make(view);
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
          if (this.live.get(view) !== live || live.held) return;
          const destroyed = view.isDestroyed;
          if (!destroyed && this.isIn(view)) return;
          if (destroyed) this.live.set(view, null);
          else this.live.delete(view);
          live.value.destroy?.();
        });
      },
    };
  };

  /** The instance in `view`, made now if need be; null where the editor hasn't the plugin or is destroyed. */
  // Not by `isDestroyed` alone: react-prosemirror's view says so before it mounts, and between a
  // StrictMode unmount and the remount that reuses it.
  get(view: EditorView): V | null {
    const live = this.live.get(view);
    if (live === null || !this.isIn(view)) return null;
    return (live ?? this.make(view)).value;
  }

  private isIn(view: EditorView): boolean {
    const own = view.props.plugins;
    return this.holds(view.state.plugins) || (!!own && this.holds(own));
  }

  /** Whether a list of plugins has this one, asked once per list: a state's is shared by every state of its configuration. */
  private holds(plugins: readonly Plugin[]): boolean {
    let holds = this.lists.get(plugins);
    if (holds === undefined) this.lists.set(plugins, (holds = plugins.some((plugin) => plugin.spec.view === this.view)));
    return holds;
  }

  private make(view: EditorView): Live<V> {
    const live = { value: this.create(view), seen: view.state, held: 0 };
    this.live.set(view, live);
    return live;
  }
}
