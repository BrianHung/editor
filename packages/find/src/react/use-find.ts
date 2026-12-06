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
import { useCallback, useMemo } from "react";

/** Find in the nearest `<Editor.Root>`, and what can be done with it; what `Find`'s parts are built from. */
export interface UseFind extends FindState {
  /** How many matches there are. */
  total: number;
  /** Look for this instead. */
  setQuery: (query: string) => void;
  /** Turn an option on or off. */
  setOption: (option: keyof FindOptions, on: boolean) => void;
  /** Open find, or ask for its field again when it is open, keeping the query. */
  show: () => void;
  next: () => void;
  previous: () => void;
  /** Replace the current match, then move to the next. */
  replace: (replacement: string) => void;
  /** Replace every match, as one undoable change. */
  replaceAll: (replacement: string) => void;
  /** Close find. The text gets focus back, with the current match selected, unless `focusText` is false. */
  close: (focusText?: boolean) => void;
  /** The editor's element, to position a find bar against. */
  anchor: VirtualAnchor | null;
}

/** Find in the nearest `<Editor.Root>`, to build your own find bar from. Add `defineFind()` to the editor. */
export function useFind(): UseFind {
  const view = useEditorView();
  const find = useEditorState(findState, shallowEqual);
  const run = useCallback((command: Command) => !!view && command(view.state, view.dispatch, view), [view]);
  const { query } = find;
  const anchor = useMemo(() => (view ? elementAnchor(() => view.dom) : null), [view]);
  return useMemo(
    () => ({
      ...find,
      total: find.matches.length,
      setQuery: (next: string) => void run(setFindQuery(next)),
      setOption: (option: keyof FindOptions, on: boolean) => void run(setFindQuery(query, { [option]: on })),
      show: () => void run(openFind(query)),
      next: () => void run(findNext()),
      previous: () => void run(findPrevious()),
      replace: (replacement: string) => void run(replaceCurrent(replacement)),
      replaceAll: (replacement: string) => void run(replaceAll(replacement)),
      close: (focusText = true) => {
        if (run(closeFind({ select: focusText })) && focusText) view?.focus();
      },
      anchor,
    }),
    [find, run, query, view, anchor],
  );
}
