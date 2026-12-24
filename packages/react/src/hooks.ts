import {
  type Command,
  type Compartment,
  type EditorMode,
  StateEffect,
  type Extension,
  mode,
  type KeyBindings,
  keymap,
  modeOf,
  type TransactionUpdate,
  Prec,
  type Phrases,
  phrases,
  translate,
} from "@editor-components/core";
import { addTransactionListener, type Direction, textDirection } from "@editor-components/core/binding";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type DependencyList,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type RefCallback,
  useLayoutEffect,
  useContext,
  useState,
} from "react";
import { useEditorContext, EditorContext, type EditorStore } from "./context";

/** `useLayoutEffect` in a browser, `useEffect` on a server, where React 18 warns about a layout effect it can't run. */
export const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/**
 * `value` as of the last committed render, for a callback that runs later (a key, a listener) to
 * read: a render React throws away never sets it. React's `useEffectEvent`, where it is stable.
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const latest = useRef(value);
  useIsomorphicLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/*
 * Hooks over the nearest `<Editor.Root>` or `<Editor.Provider>`. They hand out ProseMirror's own state and view: read
 * with any helper that takes a state (`isActive(state, "strong")`), run any command on the view.
 */

const same = (state: EditorState) => state;

/** Two objects with the same keys and `Object.is` values; for selectors that return a few fields. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const entries = Object.entries(a);
  return entries.length === Object.keys(b).length && entries.every(([k, v]) => Object.is(v, Reflect.get(b, k)));
}

/**
 * The editor's state, or a value derived from it such as whether bold is on. The component
 * re-renders only when the selected value changes (by `equal`, `Object.is` by default), so a
 * toolbar button doesn't render on every keystroke. `select` runs on every state change, so keep it
 * cheap; pass `equal` (`shallowEqual`, say) when it returns a new object each time.
 */
export function useEditorState(): EditorState;
export function useEditorState<T>(select: (state: EditorState) => T, equal?: (a: T, b: T) => boolean): T;
export function useEditorState(select: (state: EditorState) => unknown = same, equal: (a: unknown, b: unknown) => boolean = Object.is): unknown {
  const { store } = useEditorContext("useEditorState");
  // The last answer, per state and selector, so the snapshot is stable between renders and a value
  // equal to the last keeps its identity.
  const last = useRef<{ state: EditorState; select: typeof select; value: unknown } | null>(null);
  const snapshot = () => {
    const state = store.get();
    const prev = last.current;
    if (prev && prev.state === state && prev.select === select) return prev.value;
    const next = select(state);
    const value = prev && equal(prev.value, next) ? prev.value : next;
    last.current = { state, select, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
}

/**
 * ProseMirror's `EditorView`, or null before it mounts and outside any editor, so a part that may sit
 * outside one (a menu in a sidebar) can read it. Use it in effects and event handlers.
 */
export function useEditorView(): EditorView | null {
  return useContext(EditorContext)?.view ?? null;
}

const viewing = (): EditorMode => "view";
const never = () => false;

/** The editor's mode (`Editor.Root`'s `mode`): `"edit"`, `"suggest"`, `"comment"` or `"view"`; always `"view"` under `Editor.Static`. */
export function useMode(): EditorMode {
  return useEditorState(useEditorContext("useMode").drawnOnly ? viewing : modeOf);
}

/**
 * Whether the person can change the document, directly or as suggestions: false in the `"comment"`
 * and `"view"` modes. A part hides or disables what would edit when it is false.
 */
export function useEditable(): boolean {
  return useEditorState(useEditorContext("useEditable").drawnOnly ? never : mode.isEditable);
}

/**
 * Run a command on the view, then give the text its focus back, as a button does:
 * `const run = useCommand(); <button onClick={() => run(bold.toggle)}>`. Returns whether it applied.
 */
export function useCommand(): (command: Command) => boolean {
  const { view } = useEditorContext("useCommand");
  return useCallback(
    (command: Command) => {
      if (!view || view.isDestroyed) return false;
      const applied = command(view.state, view.dispatch, view);
      view.focus();
      return applied;
    },
    [view],
  );
}

/** Run the command `make` makes once React commits, and again when `deps` change, without taking focus. */
export function useCommandEffect(make: () => Command | null | undefined, deps: DependencyList): void {
  const { view } = useEditorContext("useCommandEffect");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `deps` are the caller's, for `make`, as useMemo's are.
  const command = useMemo(make, deps);
  useIsomorphicLayoutEffect(() => {
    if (!view || !command) return;
    let live = true;
    queueMicrotask(() => {
      if (live && !view.isDestroyed) command(view.state, view.dispatch, view);
    });
    return () => {
      live = false;
    };
  }, [view, command]);
}

/**
 * Add an extension for as long as the component is mounted: a menu brings its own keys and
 * plugins, and takes them away when it goes. Its nodes and marks are not read (a state's schema
 * never changes). Pass a stable extension (made outside the component, or memoized); a new one
 * each render would be added and removed every time.
 */
export function useExtension(extension: Extension | null | undefined): void {
  const { addExtension } = useEditorContext("useExtension");
  // Before paint, so the editor has it before the first key can reach it.
  useIsomorphicLayoutEffect(() => (extension ? addExtension(extension) : undefined), [addExtension, extension]);
}

/** Options for `useKeymap`. */
export interface UseKeymapOptions {
  /** Where its keys sit among the editor's: `Prec.default`, so above a named command's (low) and below a menu's (highest). */
  prec?: ((extension: Extension) => Extension) | undefined;
}

/**
 * Keys bound while the component is mounted: `useKeymap({ "Mod-m": () => (setOpen(true), true) })`,
 * for a control of your own (a model picker on ⌘M). Sugar for `useExtension(prec(keymap.of(keys)))`:
 * each key runs the command of the latest render, so `keys` can be a new object every time; the
 * keymap is made again only when a key is added or removed, turns null or stops being null, or the
 * precedence changes. `null` unbinds a key below.
 */
export function useKeymap(keys: KeyBindings, { prec = Prec.default }: UseKeymapOptions = {}): void {
  const latest = useLatest(keys);
  // What the keymap is made from: the keys bound and the keys unbound, a line each.
  const names = Object.keys(keys);
  const bound = names.filter((key) => keys[key] !== null).join("\n");
  const unbound = names.filter((key) => keys[key] === null).join("\n");
  const extension = useMemo(() => {
    const bindings: Record<string, Command | null> = {};
    for (const key of unbound.split("\n")) if (key) bindings[key] = null;
    for (const key of bound.split("\n")) if (key) bindings[key] = (state, dispatch, view) => latest.current[key]?.(state, dispatch, view) ?? false;
    return prec(keymap.of(bindings));
  }, [bound, unbound, prec]);
  useExtension(extension);
}

/**
 * Hold `extension` in `compartment` while the component is mounted, giving the compartment back
 * what the Root put in it when it unmounts. Under `Editor.Provider`, whose owner makes the plugins,
 * the compartment holds facet values only, swapped in a transaction (`compartment.swap`). Pass a
 * stable extension (memoized), as to `useExtension`.
 */
export function useCompartment(compartment: Compartment, extension: Extension): void {
  const { reconfigure } = useEditorContext("useCompartment");
  useIsomorphicLayoutEffect(() => reconfigure(compartment, extension), [reconfigure, compartment, extension]);
}

/**
 * Run `listener` for each effect of `type` a transaction carries while the component is mounted,
 * with the latest render's closure.
 */
export function useEffectListener<T>(type: StateEffect.Type<T>, listener: (value: T, update: TransactionUpdate) => void): void {
  const { view } = useEditorContext("useEffectListener");
  const latest = useLatest(listener);
  useIsomorphicLayoutEffect(
    () =>
      view
        ? addTransactionListener(view, (update) => {
            for (const tr of update.transactions) for (const value of StateEffect.valuesOf(tr, type)) latest.current(value, update);
          })
        : undefined,
    [view, type],
  );
}

/**
 * Hear whether the editor's text has focus: `onChange(focused)` once for the view, then
 * `onChange(focused, event)` on each focus and blur.
 */
export function useFocusChange(onChange: (focused: boolean, event: FocusEvent | null) => void): void {
  const { view } = useEditorContext("useFocusChange");
  const latest = useLatest(onChange);
  useEffect(() => {
    if (!view) return;
    const focus = (event: FocusEvent) => latest.current(true, event);
    const blur = (event: FocusEvent) => latest.current(false, event);
    latest.current(view.hasFocus(), null);
    view.dom.addEventListener("focus", focus);
    view.dom.addEventListener("blur", blur);
    return () => {
      view.dom.removeEventListener("focus", focus);
      view.dom.removeEventListener("blur", blur);
    };
  }, [view]);
}

/** A ref a part sets: a callback (a state setter too) or an object, as React 18 and 19 both type them. */
export type SetRef<T> = RefCallback<T> | { current: T | null } | null | undefined;

/** Give `node` to a ref of either kind. */
export function setRef<T>(ref: SetRef<T>, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/**
 * One ref that sets both a part's own (an object, or a state setter) and the one passed to it. It
 * changes only when one of them does, so React doesn't call it again on every render.
 */
export function useMergedRef<T>(own: SetRef<T>, passed: SetRef<T>): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      setRef(own, node);
      setRef(passed, node);
    },
    [own, passed],
  );
}

/** Says a phrase in the editor's words: `say("Copy code")`, `say("$1 of $2", 3, 12)`. */
export type Phrase = (english: string, ...insert: unknown[]) => string;

const none: readonly Phrases[] = [];
const unchanging = () => () => {};
const noStore: EditorStore | null = null;

/**
 * A function that says a phrase as the nearest editor's `phrases` translate it, as `phrase(state, …)`
 * does: the same translation for node views, plugin views and React parts. Outside an editor, and
 * for phrases no translation has, it says the English. The component re-renders only when the
 * translations change.
 */
export function usePhrase(): Phrase {
  const store = useContext(EditorContext)?.store ?? noStore;
  const read = () => (store ? phrases.get(store.get()) : none);
  const records = useSyncExternalStore(store ? store.subscribe : unchanging, read, read);
  return useCallback<Phrase>((english, ...insert) => translate(records, english, insert), [records]);
}

/**
 * Which way the nearest editor's text runs, read from its DOM as core's `textDirection` reads it (a
 * `dir` attribute or CSS `direction` on the editor or anything around it), as of its last state:
 * for a part placed beside the text (a block's handle at the line's start), or a popup portalled out
 * of the editor that should run the same way (`dir={useTextDirection()}`). `"ltr"` until the view
 * mounts, and outside an editor.
 */
export function useTextDirection(): Direction {
  const context = useContext(EditorContext);
  const view = context?.view;
  const read = () => (view && !view.isDestroyed ? textDirection(view) : "ltr");
  return useSyncExternalStore(context ? context.store.subscribe : unchanging, read, read);
}

/** What `useCopy` gives: `copy(text)` puts text on the clipboard, and `copied` is true for a moment after. */
export interface UseCopy {
  copied: boolean;
  copy: (text: string) => void;
}

/** Options for `useCopy`. */
export interface UseCopyOptions {
  /** How long `copied` stays true after a copy, in ms. Default 1500. */
  duration?: number | undefined;
}

/**
 * Copy text to the clipboard, with `copied` true for `duration` ms after (for a "Copied" label or a
 * check), from the last copy. A refused copy (no permission, or the page isn't focused) copied
 * nothing, so nothing shows.
 */
export function useCopy({ duration = 1500 }: UseCopyOptions = {}): UseCopy {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const copy = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text).then(
        () => {
          if (!live.current) return;
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), duration);
        },
        // A copy the browser refused (no permission, no focus) leaves the button as it was.
        () => {},
      );
    },
    [duration],
  );
  return { copied, copy };
}
