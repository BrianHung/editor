import {
  closeFind,
  type FindOptions,
  type FindState,
  findNext,
  findPrevious,
  findState,
  openFind,
  replaceAll,
  replaceCurrent,
  setFindQuery,
} from "@editor-components/find";
import { elementAnchor, shallowEqual, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { type RefObject, useCallback, useMemo, useRef } from "react";

/** Options for `UseFind.close`. */
export interface CloseOptions {
  /** Select the current match in the text. Default true. */
  select?: boolean;
  /** Give the text its focus back. Default true. */
  focus?: boolean;
}

/** Find in the nearest `<Editor.Root>`, and what can be done with it; what `Find`'s parts are built from. */
export interface UseFind extends FindState {
  /** The editor's element, to position a find bar against. */
  anchor: VirtualAnchor | null;
  /** How many matches there are. */
  total: number;
  /** Look for this instead. */
  setQuery: (query: string) => void;
  /** Turn an option on or off. */
  setOption: (option: keyof FindOptions, on: boolean) => void;
  /** Open find, keeping the query, and focus the find field with its text selected. */
  show: () => void;
  next: () => void;
  previous: () => void;
  /** Replace the current match, then move to the next. */
  replace: (replacement: string) => void;
  /** Replace every match, as one undoable change. */
  replaceAll: (replacement: string) => void;
  /** Close find. By default the current match is selected and the text gets its focus back. */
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
  const find = useEditorState(findState, shallowEqual);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const run = useCallback((command: Command) => !!view && command(view.state, view.dispatch, view), [view]);
  const { query } = find;
  const anchor = useMemo(() => (view ? elementAnchor(() => view.dom) : null), [view]);
  return useMemo(
    () => ({
      ...find,
      anchor,
      total: find.matches.length,
      setQuery: (next: string) => void run(setFindQuery(next)),
      setOption: (option: keyof FindOptions, on: boolean) => void run(setFindQuery(query, { [option]: on })),
      show: () => {
        if (run(openFind(query))) focusField(inputRef.current);
      },
      next: () => void run(findNext()),
      previous: () => void run(findPrevious()),
      replace: (replacement: string) => void run(replaceCurrent(replacement)),
      replaceAll: (replacement: string) => void run(replaceAll(replacement)),
      close: ({ select = true, focus = true }: CloseOptions = {}) => {
        if (run(closeFind({ select })) && focus) view?.focus();
      },
      inputRef,
    }),
    [find, run, query, view, anchor],
  );
}
