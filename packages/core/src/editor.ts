import { DOMParser, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Plugin, PluginKey, Selection } from "prosemirror-state";
import { EditorView, type DirectEditorProps } from "prosemirror-view";
import type { Extension, ExtensionTyping } from "./extension";
import { resolve } from "./resolve";

/** Content an editor starts with: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

// biome-ignore lint/suspicious/noExplicitAny: argument lists of any shape.
type Commands<C extends Record<string, any[]> | undefined> = { [K in keyof C]: (...args: C[K] extends any[] ? C[K] : never) => boolean };

export interface Editor<T extends ExtensionTyping = ExtensionTyping> {
  readonly schema: Schema;
  /** Every plugin, in the order they run. Pass them to a view you make yourself. */
  readonly plugins: readonly Plugin[];
  /** The view showing this editor, once one is mounted (by `mount`, or a framework's binding). */
  readonly view: EditorView | null;
  /** The view's state, or a state made from the default content before one is mounted. */
  readonly state: EditorState;
  /** Run a command on the view: `editor.commands.toggleBold()`. False when it doesn't apply. */
  readonly commands: Commands<T["commands"]>;
  /** Whether a command would apply, without running it: `editor.can.toggleBold()`. */
  readonly can: Commands<T["commands"]>;
  /** Run any ProseMirror command on the view. */
  exec(command: Command): boolean;
  /** A state with this editor's schema and plugins. */
  createState(options?: { content?: Content; selection?: "start" | "end" | Selection }): EditorState;
  /** Show the editor in `place` (plain DOM). Returns the view; `unmount` destroys it. */
  mount(place: HTMLElement, props?: Omit<DirectEditorProps, "state">): EditorView;
  unmount(): void;
  focus(): void;
}

export interface EditorOptions<T extends ExtensionTyping> {
  extension: Extension<T>;
  /** What a new state holds. Empty by default. */
  defaultContent?: Content;
}

const viewKey = new PluginKey("editor-view");

/** An editor from its extensions: `createEditor({ extension: union(defineDoc(), defineText(), …) })`. */
export function createEditor<T extends ExtensionTyping>({ extension, defaultContent }: EditorOptions<T>): Editor<T> {
  const { schema, plugins: own, commands: creators } = resolve(extension);
  let view: EditorView | null = null;
  let mounted: EditorView | null = null;
  let initial: EditorState | null = null;

  // Knows which view shows the editor, however it was made (mount, or React's binding).
  const tracker = new Plugin({
    key: viewKey,
    view: (v) => {
      view = v;
      return {
        destroy: () => {
          if (view === v) view = null;
        },
      };
    },
  });
  const plugins = [...own, tracker];

  const docOf = (content: Content | undefined): Node | undefined => {
    if (content === undefined) return undefined;
    if (typeof content === "string") {
      const el = document.createElement("div");
      el.innerHTML = content;
      return DOMParser.fromSchema(schema).parse(el);
    }
    if ("type" in content && typeof (content as Node).nodeSize === "number") return content as Node;
    return schema.nodeFromJSON(content);
  };

  const createState: Editor<T>["createState"] = ({ content = defaultContent, selection } = {}) => {
    const doc = docOf(content);
    const state = EditorState.create({ schema, plugins, doc });
    if (!selection) return state;
    const sel = selection === "start" ? Selection.atStart(state.doc) : selection === "end" ? Selection.atEnd(state.doc) : selection;
    return state.apply(state.tr.setSelection(sel));
  };

  const run = (command: Command, dispatch: boolean) => {
    if (!view) return false;
    return command(view.state, dispatch ? view.dispatch : undefined, view);
  };
  const commandTable = (dispatch: boolean) =>
    new Proxy({} as Commands<T["commands"]>, {
      get: (_, name: string) => {
        const make = creators[name];
        if (!make) return undefined;
        return (...args: unknown[]) => run(make(...args), dispatch);
      },
      has: (_, name: string) => name in creators,
      ownKeys: () => Object.keys(creators),
      getOwnPropertyDescriptor: (_, name: string) => (name in creators ? { enumerable: true, configurable: true } : undefined),
    });

  return {
    schema,
    plugins,
    get view() {
      return view;
    },
    get state() {
      if (view) return view.state;
      initial ??= createState();
      return initial;
    },
    commands: commandTable(true),
    can: commandTable(false),
    exec: (command) => run(command, true),
    createState,
    mount(place, props = {}) {
      mounted?.destroy();
      mounted = new EditorView(place, { ...props, state: createState() });
      return mounted;
    },
    unmount() {
      mounted?.destroy();
      mounted = null;
    },
    focus() {
      view?.focus();
    },
  };
}
