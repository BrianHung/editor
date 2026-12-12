import {
  addTransactionListener,
  type Compartment,
  defineKeymap,
  type EditorMode,
  type EffectType,
  effectsOf,
  type Extension,
  isEditable,
  type KeyBindings,
  modeOf,
  Priority,
  type TransactionUpdate,
  withPriority,
} from "@editor-components/core";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type DependencyList, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useEditorContext } from "./context";
import { useIsomorphicLayoutEffect } from "./layout-effect";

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

/** ProseMirror's `EditorView`, or null before it mounts. Use it in effects and event handlers. */
export function useEditorView(): EditorView | null {
  return useEditorContext("useEditorView").view;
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
  return useEditorState(useEditorContext("useEditable").drawnOnly ? never : isEditable);
}

/**
 * Run a command on the view, then give the text its focus back, as a button does:
 * `const run = useCommand(); <button onClick={() => run(toggleBold)}>`. Returns whether it applied.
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

/**
 * Run the command `make` makes on the view once React has committed, and again whenever `deps`
 * change, without taking focus: `useEffect` for a command, for state that follows a prop (a
 * placeholder, the people `@` offers). As `useMemo`, `make` runs when `deps` change; a null command
 * runs nothing.
 *
 * ```tsx
 * useCommandEffect(() => setPeople(people), [people]);
 * ```
 *
 * A dispatch from a layout effect would flush React in the middle of its commit, so it runs just
 * after, on a view that is still mounted, and before a key can reach it. For a command from an
 * event handler, use `useCommand`.
 */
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
  /** Where its keys sit among the editor's: default, so above a named command's (low) and below a menu's (highest). */
  priority?: Priority;
}

/**
 * Keys bound while the component is mounted: `useKeymap({ "Mod-m": () => (setOpen(true), true) })`,
 * for a control of your own (a model picker on ⌘M). Sugar for `useExtension(withPriority(defineKeymap(keys), priority))`:
 * each key runs the command of the latest render, so `keys` can be a new object every time; the
 * keymap is made again only when its keys' names, or the priority, change. `null` unbinds a key below.
 */
export function useKeymap(keys: KeyBindings, { priority = Priority.default }: UseKeymapOptions = {}): void {
  const latest = useRef(keys);
  latest.current = keys;
  const names = Object.keys(keys).join("\n");
  const extension = useMemo(
    () =>
      withPriority(
        defineKeymap(
          Object.fromEntries(
            names
              .split("\n")
              .filter(Boolean)
              .map((key): [string, Command | null] =>
                latest.current[key] === null ? [key, null] : [key, (state, dispatch, view) => latest.current[key]?.(state, dispatch, view) ?? false],
              ),
          ),
        ),
        priority,
      ),
    [names, priority],
  );
  useExtension(extension);
}

/**
 * While the component is mounted, `compartment` holds `extension`: the React way to call
 * `compartment.reconfigure`. A new `extension` swaps it again; unmounting gives the compartment back
 * what the Root's extension put in it.
 *
 * ```tsx
 * useCompartment(spellcheck, enabled ? defineSpellcheck() : union());
 * ```
 */
export function useCompartment(compartment: Compartment, extension: Extension): void {
  const { reconfigure } = useEditorContext("useCompartment");
  useIsomorphicLayoutEffect(() => reconfigure(compartment, extension), [reconfigure, compartment, extension]);
}

/**
 * Run `listener` for each effect of `type` a transaction carries, once per effect, while the
 * component is mounted: the React side of an event, an effect that no state keeps. The listener is
 * the latest render's, so it can close over props; it runs after the view has drawn the transaction.
 *
 * ```tsx
 * useEffectListener(toolbarFocusRequested, () => toolbar.current?.focus());
 * ```
 *
 * It adds no extension (`addTransactionListener`), so it works under `Editor.Provider` too.
 */
export function useEffectListener<T>(type: EffectType<T>, listener: (value: T, update: TransactionUpdate) => void): void {
  const { view } = useEditorContext("useEffectListener");
  const latest = useRef(listener);
  useIsomorphicLayoutEffect(() => {
    latest.current = listener;
  });
  useIsomorphicLayoutEffect(
    () =>
      view
        ? addTransactionListener(view, (update) => {
            for (const tr of update.transactions) for (const value of effectsOf(tr, type)) latest.current(value, update);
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
  const latest = useRef(onChange);
  useIsomorphicLayoutEffect(() => {
    latest.current = onChange;
  });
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
