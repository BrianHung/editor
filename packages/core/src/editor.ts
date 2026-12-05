import { type Attrs, DOMParser, DOMSerializer, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Plugin, PluginKey, Selection } from "prosemirror-state";
import { EditorView, type DirectEditorProps } from "prosemirror-view";
import { isActive } from "./commands";
import { type Extension, type ExtensionTyping, union } from "./extension";
import { flatten, resolve } from "./resolve";

/** Content an editor starts with: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

// biome-ignore lint/suspicious/noExplicitAny: argument lists of any shape.
type Commands<C extends Record<string, any[]> | undefined> = {
  // biome-ignore lint/suspicious/noExplicitAny: argument lists of any shape.
  [K in keyof NonNullable<C>]: (...args: NonNullable<C>[K] extends any[] ? NonNullable<C>[K] : never) => boolean;
};
interface ChainBase<Self> {
  /** Focus the view when the chain runs: for a toolbar button that took focus. */
  focus(): Self;
  /** Run the commands as one transaction. If any doesn't apply, none do; returns whether they did. */
  run(): boolean;
}
// biome-ignore lint/suspicious/noExplicitAny: argument lists of any shape.
export type Chain<C extends Record<string, any[]> | undefined> = string extends keyof NonNullable<C>
  ? // biome-ignore lint/suspicious/noExplicitAny: an editor of unknown extensions chains any command.
    Record<string, any>
  : // biome-ignore lint/suspicious/noExplicitAny: argument lists of any shape.
    ChainBase<Chain<C>> & { [K in keyof C]: (...args: C[K] extends any[] ? C[K] : never) => Chain<C> };

export interface Editor<T extends ExtensionTyping = ExtensionTyping> {
  readonly schema: Schema;
  /** Every plugin, in the order they run, including those added with `use`. Pass them to a view you make yourself. */
  readonly plugins: readonly Plugin[];
  /** The view showing this editor, once one is mounted (by `mount`, or a framework's binding). */
  readonly view: EditorView | null;
  /** The view's state, or a state made from the default content before one is mounted. */
  readonly state: EditorState;
  /** Run a command on the view: `editor.commands.toggleBold()`. False when it doesn't apply. */
  readonly commands: Commands<T["commands"]>;
  /** Whether a command would apply, without running it: `editor.can.toggleBold()`. */
  readonly can: Commands<T["commands"]>;
  /**
   * Several commands as one step: `editor.chain().focus().toggleBold().setLink(url).run()`. Each
   * sees the state the one before left, and undo takes them back together.
   */
  chain(): Chain<T["commands"]>;
  /** Run any ProseMirror command on the view. */
  exec(command: Command): boolean;
  /** Whether a mark or node is active: `isActive("strong")`, `isActive("heading", { level: 2 })`. */
  isActive(name: string, attrs?: Attrs): boolean;
  /** The document as ProseMirror JSON, the format to store. */
  getJSON(): Record<string, unknown>;
  /** The document as HTML, from the schema's `toDOM`. */
  getHTML(): string;
  /** The document's text, with blocks separated by `separator` (a blank line by default). */
  getText(separator?: string): string;
  /** Replace the document (a node, its JSON, or HTML) in one undoable step. */
  setContent(content: Content): void;
  /** A state with this editor's schema and plugins. */
  createState(options?: { content?: Content; selection?: "start" | "end" | Selection }): EditorState;
  /**
   * Add an extension while the editor runs (a menu's keys while it is mounted): its plugins, keys,
   * rules and commands, never nodes or marks, which are fixed when the editor is made. Returns a
   * function that takes it out again.
   */
  use(extension: Extension): () => void;
  /** Be told when `use` changes the plugins, to reconfigure a state you hold yourself. */
  subscribe(listener: () => void): () => void;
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
  const base = resolve(extension);
  const { schema } = base;
  let creators = base.commands;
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
  let plugins: Plugin[] = [...base.plugins, tracker];

  // Extensions added with `use`, in order. Each change re-resolves the plugins over the same schema.
  const added: Extension[] = [];
  const listeners = new Set<() => void>();
  const reresolve = () => {
    const next = added.length ? resolve(union(extension, ...added), schema) : base;
    plugins = [...next.plugins, tracker];
    creators = next.commands;
    // A view this editor made itself is reconfigured here; a framework's binding does its own.
    if (mounted) mounted.updateState(mounted.state.reconfigure({ plugins }));
    for (const listener of listeners) listener();
  };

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

  // Every command in a chain writes to one transaction, through a state that reads from it.
  const chain = (): Chain<T["commands"]> => {
    const commands: Command[] = [];
    let focus = false;
    const proxy = new Proxy({} as Chain<T["commands"]>, {
      get: (_, name: string) => {
        if (name === "focus") return () => ((focus = true), proxy);
        if (name === "run") return () => runChain(commands, focus);
        const make = creators[name];
        if (!make) return undefined;
        return (...args: unknown[]) => (commands.push(make(...args)), proxy);
      },
    });
    return proxy;
  };
  const runChain = (commands: Command[], focus: boolean) => {
    if (!view) return false;
    const { state } = view;
    const tr = state.tr;
    const current = new Proxy(state, {
      get: (target, key) => {
        if (key === "tr") return tr;
        if (key === "doc") return tr.doc;
        if (key === "selection") return tr.selection;
        if (key === "storedMarks") return tr.storedMarks ?? (tr.docChanged || tr.selectionSet ? null : state.storedMarks);
        return Reflect.get(target, key);
      },
    });
    const ok = commands.every((command) => command(current, () => {}, view ?? undefined));
    if (ok && (tr.docChanged || tr.selectionSet || tr.storedMarksSet)) view.dispatch(tr);
    if (focus) view.focus();
    return ok;
  };

  return {
    schema,
    get plugins() {
      return plugins;
    },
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
    chain,
    exec: (command) => run(command, true),
    isActive(name, attrs) {
      return isActive(this.state, name, attrs);
    },
    getJSON() {
      return this.state.doc.toJSON();
    },
    getHTML() {
      const el = document.createElement("div");
      el.append(DOMSerializer.fromSchema(schema).serializeFragment(this.state.doc.content));
      return el.innerHTML;
    },
    getText(separator = "\n\n") {
      const { doc } = this.state;
      return doc.textBetween(0, doc.content.size, separator, "\n");
    },
    setContent(content) {
      const doc = docOf(content);
      if (!doc) return;
      if (!view) {
        initial = createState({ content: doc });
        return;
      }
      const { tr } = view.state;
      view.dispatch(tr.replaceWith(0, tr.doc.content.size, doc.content));
    },
    use(more) {
      if (flatten(more).some((f) => f.kind === "node" || f.kind === "mark")) {
        throw new Error("Nodes and marks are fixed when the editor is made: pass them to createEditor, not use().");
      }
      added.push(more);
      reresolve();
      let done = false;
      return () => {
        if (done) return;
        done = true;
        added.splice(added.indexOf(more), 1);
        reresolve();
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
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
