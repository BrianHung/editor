import type { EditorState, Plugin, PluginView } from "prosemirror-state";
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

/**
 * The per-editor part of a plugin: `new Plugin({ view: completions.view })`, in the state's plugins
 * or the view's own (`new EditorView(place, { plugins })`). Its instance lives while the editor has
 * the plugin: made when first asked for, kept through a reconfigure, as CodeMirror keeps a plugin's,
 * and destroyed once the editor or the plugin is gone.
 *
 * Unlike CodeMirror's, it isn't an extension itself: its `view` goes in a ProseMirror `Plugin`,
 * which holds the rest of what the plugin does (its state, props and key).
 *
 * `destroy` is called a microtask after the editor stops holding the plugin, not at once:
 * prosemirror-view destroys every plugin view both on `view.destroy()` and on any change to the
 * state's plugins, and makes them again in the second case only, and at the time of the call the two
 * can't be told apart.
 */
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

  /**
   * @internal The instance in `view`, made now if the plugin's view isn't yet (a React part's layout
   * effect runs before it); null where the editor hasn't the plugin, or once the editor is
   * destroyed. Not by `isDestroyed` alone: react-prosemirror's view says so before it mounts, and
   * between a StrictMode unmount and the remount that reuses it.
   */
  instanceIn(view: EditorView): V | null {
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

/** `plugin`'s instance in `view`, or null where the editor hasn't the plugin or is destroyed: CodeMirror's `view.plugin(p)`. */
export function pluginViewOf<V extends PluginView>(view: EditorView, plugin: ViewPlugin<V>): V | null {
  return plugin.instanceIn(view);
}
