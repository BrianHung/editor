import type { Extension } from "@editor-components/core";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useCallback, useEffect, useRef } from "react";
import { useEditorContext } from "./context";

/*
 * Hooks over the nearest `<Editor.Root>`. They hand out ProseMirror's own state and view: read
 * with any helper that takes a state (`isActive(state, "strong")`), run any command on the view.
 */

const same = <T>(state: T) => state;

/**
 * The editor's state, or a value derived from it such as whether bold is on: the component
 * re-renders when the state does, and `select` should be cheap. Pass `equal` to keep the previous
 * value (and its identity) when an object would otherwise be new each time.
 */
export function useEditorState(): EditorState;
export function useEditorState<T>(select: (state: EditorState) => T, equal?: (a: T, b: T) => boolean): T;
export function useEditorState<T>(select: (state: EditorState) => T = same as (state: EditorState) => T, equal: (a: T, b: T) => boolean = Object.is): T {
  const { state } = useEditorContext("useEditorState");
  const last = useRef<{ value: T } | null>(null);
  const next = select(state);
  if (!last.current || !equal(last.current.value, next)) last.current = { value: next };
  return last.current.value;
}

/** ProseMirror's `EditorView`, or null before it mounts. Use it in effects and event handlers. */
export function useEditorView(): EditorView | null {
  return useEditorContext("useEditorView").view;
}

/**
 * Run a command on the view, then give the text its focus back, as a button does:
 * `const run = useCommand(); <button onClick={() => run(toggleBold())}>`. Returns whether it applied.
 */
export function useCommand(): (command: Command) => boolean {
  const { view } = useEditorContext("useCommand");
  return useCallback(
    (command: Command) => {
      if (!view) return false;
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
  useEffect(() => (extension ? addExtension(extension) : undefined), [addExtension, extension]);
}
