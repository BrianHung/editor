import type { Editor, Extension, TypingOf } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { useRef } from "react";
import { useEditorContext } from "../context";

/**
 * A value derived from the editor's state, such as whether bold is on: the component re-renders
 * when the state does, and `select` should be cheap. Pass `equal` to keep the previous value (and
 * its identity) when an object would otherwise be new each time.
 */
export function useEditorState<T>(select: (state: EditorState, editor: Editor) => T, equal: (a: T, b: T) => boolean = Object.is): T {
  const { state, editor } = useEditorContext("useEditorState");
  const last = useRef<{ value: T } | null>(null);
  const next = select(state, editor);
  if (!last.current || !equal(last.current.value, next)) last.current = { value: next };
  return last.current.value;
}

/**
 * The editor from the nearest `<Editor.Root>`: run its commands from a button. Pass the type of
 * the extension it was made with to type its commands: `useEditorInstance<typeof extension>()`.
 */
export function useEditorInstance<E extends Extension = Extension>(): Editor<TypingOf<E>> {
  return useEditorContext("useEditorInstance").editor as Editor<TypingOf<E>>;
}
