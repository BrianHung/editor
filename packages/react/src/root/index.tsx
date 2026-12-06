import { type Compartment, type Content, type Extension, createState, resolve, union } from "@editor-components/core";
import { type MarkViewComponentProps, type NodeViewComponentProps, ProseMirror, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentType, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { EditorContext, createEditorStore } from "../context";
import { useIsomorphicLayoutEffect } from "../layout-effect";

/** Props for `Editor.Root`. */
export interface EditorRootProps {
  /**
   * What the editor is made of: its nodes, marks, keys and plugins. Read once, when the Root
   * mounts, like `defaultContent`; to change the plugins of a running editor, use `useExtension`.
   */
  extension: Extension;
  /** What it starts with: a ProseMirror node, its JSON, or HTML. Read once. */
  defaultContent?: Content;
  /** Called after every change to the document (not on selection moves). */
  onDocChange?: (doc: Node, state: EditorState) => void;
  /** Called after every transaction, with the new state. */
  onStateChange?: (state: EditorState, tr: Transaction) => void;
  /** Whether it can be edited. */
  editable?: boolean;
  children?: ReactNode;
}

const NONE: readonly Extension[] = [];
const NO_CONTENTS: ReadonlyMap<Compartment, Extension> = new Map();

// The components `defineNodeComponent` and `defineMarkComponent` typed; core keeps them opaque.
type NodeViewComponents = Record<string, ComponentType<NodeViewComponentProps>>;
type MarkViewComponents = Record<string, ComponentType<MarkViewComponentProps>>;

/** Hands the mounted view up to the Root. */
function ViewBridge({ onView }: { onView: (view: EditorView | null) => void }) {
  useEditorEffect((view) => {
    onView(view);
    return () => onView(null);
  }, []);
  return null;
}

/**
 * The editor: a ProseMirror state made from `extension`, and its view, for the parts inside:
 * `<Editor.Content>` for the text, and any toolbar or menu, which read the state with
 * `useEditorState` and run commands on the view.
 */
export function EditorRoot({ extension: initial, defaultContent, onDocChange, onStateChange, editable = true, children }: EditorRootProps) {
  // The base extension, as it was on mount; a new value of the prop later is not read.
  const [extension] = useState(() => initial);
  // react-prosemirror keys its React node views with this plugin; one instance, so its state is kept.
  const [keys] = useState(() => reactKeys());
  const [state, setState] = useState(() => {
    const made = createState(extension, { content: defaultContent });
    return made.reconfigure({ plugins: [...made.plugins, keys] });
  });
  // The parts read the state from this store, and hear of a new one once it is rendered, so the
  // view and the parts agree.
  const [store] = useState(() => createEditorStore(state));
  useIsomorphicLayoutEffect(() => {
    if (store.get() === state) return;
    store.set(state);
    store.notify();
  }, [store, state]);
  const [view, setView] = useState<EditorView | null>(null);
  // Transactions can come several before a render (a paste, a plugin's follow-up), so each applies
  // to the newest state, kept here, and the callbacks run once per transaction, outside React's updater.
  const latest = useRef(state);
  latest.current = state;
  const callbacks = useRef({ onDocChange, onStateChange });
  callbacks.current = { onDocChange, onStateChange };
  const dispatchTransaction = (tr: Transaction) => {
    const next = latest.current.apply(tr);
    latest.current = next;
    setState(next);
    callbacks.current.onStateChange?.(next, tr);
    if (tr.docChanged) callbacks.current.onDocChange?.(next.doc, next);
  };

  // Extensions added while the editor runs (a menu's keys, from useExtension). Their plugins are
  // resolved against the state's schema with the base, so every plugin keeps its state.
  const [added, setAdded] = useState<readonly Extension[]>(NONE);
  const addExtension = useCallback((more: Extension) => {
    setAdded((list) => [...list, more]);
    return () => setAdded((list) => list.filter((e) => e !== more));
  }, []);
  // What compartments hold now, where it isn't what the tree gives them (from useCompartment).
  const [contents, setContents] = useState<ReadonlyMap<Compartment, Extension>>(NO_CONTENTS);
  const reconfigure = useCallback((compartment: Compartment, more: Extension) => {
    setContents((map) => new Map(map).set(compartment, more));
    return () =>
      setContents((map) => {
        if (map.get(compartment) !== more) return map;
        const next = new Map(map);
        next.delete(compartment);
        return next;
      });
  }, []);
  // What the base and the added extensions resolve to. Resolving is cached per schema, so the
  // plugins and components are the same objects until an extension comes or goes.
  const resolved = useMemo(() => resolve(union(extension, ...added), state.schema, { compartments: contents }), [extension, added, contents, state.schema]);
  // Before paint, as useExtension adds them, so a menu's keys are in the state before a key can come.
  useIsomorphicLayoutEffect(() => {
    // Nothing added or swapped yet: the state already has the base's plugins.
    if (added === NONE && contents === NO_CONTENTS) return;
    const next = latest.current.reconfigure({ plugins: [...resolved.plugins, keys] });
    latest.current = next;
    setState(next);
  }, [added, contents, resolved, keys]);

  const context = useMemo(() => ({ store, view, editable, addExtension, reconfigure }), [store, view, editable, addExtension, reconfigure]);
  return (
    <EditorContext.Provider value={context}>
      <ProseMirror
        state={state}
        dispatchTransaction={dispatchTransaction}
        editable={() => editable}
        nodeViewComponents={resolved.components.nodes as NodeViewComponents}
        markViewComponents={resolved.components.marks as MarkViewComponents}
      >
        <ViewBridge onView={setView} />
        {children}
      </ProseMirror>
    </EditorContext.Provider>
  );
}
