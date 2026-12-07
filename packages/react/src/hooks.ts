import { type Compartment, type EditorMode, type Extension, isEditable, modeOf } from "@editor-components/core";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { useEditorContext } from "./context";
import { useIsomorphicLayoutEffect } from "./layout-effect";

/*
 * Hooks over the nearest `<Editor.Root>` or `<Editor.Provider>`. They hand out ProseMirror's own state and view: read
 * with any helper that takes a state (`isActive(state, "strong")`), run any command on the view.
 */

const same = <T>(state: T) => state;

/** Two objects with the same keys and `Object.is` values; for selectors that return a few fields. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * The editor's state, or a value derived from it such as whether bold is on. The component
 * re-renders only when the selected value changes (by `equal`, `Object.is` by default), so a
 * toolbar button doesn't render on every keystroke. `select` runs on every state change, so keep it
 * cheap; pass `equal` (`shallowEqual`, say) when it returns a new object each time.
 */
export function useEditorState(): EditorState;
export function useEditorState<T>(select: (state: EditorState) => T, equal?: (a: T, b: T) => boolean): T;
export function useEditorState<T>(select: (state: EditorState) => T = same as (state: EditorState) => T, equal: (a: T, b: T) => boolean = Object.is): T {
  const { store } = useEditorContext("useEditorState");
  // The last answer, per state and selector, so the snapshot is stable between renders and a value
  // equal to the last keeps its identity.
  const last = useRef<{ state: EditorState; select: typeof select; value: T } | null>(null);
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

/** The editor's mode (`Editor.Root`'s `mode`): `"edit"`, `"suggest"`, `"comment"` or `"view"`. */
export function useMode(): EditorMode {
  return useEditorState(modeOf);
}

/**
 * Whether the person can change the document, directly or as suggestions: false in the `"comment"`
 * and `"view"` modes. A part hides or disables what would edit when it is false.
 */
export function useEditable(): boolean {
  return useEditorState(isEditable);
}

/**
 * Run a command on the view, then give the text its focus back, as a button does:
 * `const run = useCommand(); <button onClick={() => run(toggleBold())}>`. Returns whether it applied.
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
