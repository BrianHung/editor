import {
  closeFind,
  type FindOptions,
  type FindState,
  findNext,
  findOf,
  findPrev,
  openFindWith,
  replaceAllMatches,
  replaceMatch,
  setFindQuery,
  setFindReplacement,
} from "@editor-components/find";
import { type CloseOptions, elementAnchor, shallowEqual, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { isEditable } from "@editor-components/core";
import type { Command } from "prosemirror-state";
import { type RefObject, useCallback, useMemo, useRef } from "react";

/** Find in the nearest `<Editor.Root>`, and what can be done with it; what `Find`'s parts are built from. */
export interface UseFind extends FindState {
  /** The editor's element, to position a find bar against. */
  anchor: VirtualAnchor | null;
  /** How many matches there are. */
  total: number;
  /** Whether there is a match to replace and the editor's mode can edit. */
  canReplace: boolean;
  /** Look for this instead. */
  setQuery: (query: string) => void;
  /** Turn an option on or off. */
  setOption: (option: keyof FindOptions, on: boolean) => void;
  /** Open find, keeping the query, and focus the find field with its text selected. */
  show: () => void;
  /** Select the next match, wrapping to the first. */
  next: () => void;
  /** Select the previous match, wrapping to the last. */
  previous: () => void;
  /** Replace matches with this from here on. */
  setReplacement: (replacement: string) => void;
  /** Replace the current match, then move to the next. */
  replace: () => void;
  /** Replace every match, as one undoable change. */
  replaceAll: () => void;
  /** Close find, leaving the current match selected. The text gets its focus back unless `focus` is false. */
  close: (options?: CloseOptions) => void;
  /** The find field, which `Find.Input` attaches; a field of your own attaches it to take focus from `show`. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Focus a field and select its text, for typing a new query over the old. */
export const focusField = (input: HTMLInputElement | null) => {
  input?.focus();
  input?.select();
};

/** Find in the nearest `<Editor.Root>`, to build your own find bar from. Add `defineFind()` to the editor. */
export function useFind(): UseFind {
  const view = useEditorView();
  const find = useEditorState(findOf, shallowEqual);
  const editable = useEditorState(isEditable);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const run = useCallback((command: Command) => !!view && command(view.state, view.dispatch, view), [view]);
  const { query } = find;
  const anchor = useMemo(() => (view ? elementAnchor(() => view.dom) : null), [view]);
  return useMemo(
    () => ({
      ...find,
      anchor,
      total: find.matches.length,
      canReplace: editable && find.matches.length > 0,
      setQuery: (next: string) => void run(setFindQuery(next)),
      setOption: (option: keyof FindOptions, on: boolean) => void run(setFindQuery(query, { [option]: on })),
      show: () => {
        if (run(openFindWith(query))) focusField(inputRef.current);
      },
      next: () => void run(findNext),
      previous: () => void run(findPrev),
      setReplacement: (replacement: string) => void run(setFindReplacement(replacement)),
      replace: () => void run(replaceMatch),
      replaceAll: () => void run(replaceAllMatches),
      close: ({ focus = true }: CloseOptions = {}) => {
        if (run(closeFind) && focus) view?.focus();
      },
      inputRef,
    }),
    [find, editable, run, query, view, anchor],
  );
}
