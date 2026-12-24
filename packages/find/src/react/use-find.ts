import { find as search, type FindListeners, type FindQuery, type FindState, findOf } from "@editor-components/find";
import { type CloseOptions, elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useExtension } from "@editor-components/react";
import { shallowEqual, useLatest } from "@editor-components/react/utils";
import { type ChangeSource, type Command, markSource, mode } from "@editor-components/core";

import { type RefObject, useCallback, useMemo, useRef } from "react";

/** Find in the nearest `<Editor.Root>`, and what can be done with it; what `Find`'s parts are built from. */
export interface UseFind extends FindState {
  /** The editor's element, to position a find bar against. */
  anchor: VirtualAnchor | null;
  /** How many matches there are. */
  total: number;
  /** Whether there is a match to replace and the editor's mode can edit. */
  replaceable: boolean;
  /** Look for this instead; `source` says why (`{ reason: "input", event }` from a field). */
  setQuery: (query: string, source?: ChangeSource) => void;
  /** Turn an option on or off. */
  setOption: (option: keyof FindQuery, on: boolean, source?: ChangeSource) => void;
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
  /**
   * Close find, leaving the current match selected. The text gets its focus back unless `focus` is
   * false; `source` says why.
   */
  close: (options?: CloseOptions & { source?: ChangeSource | undefined }) => void;
  /** The find field, which `Find.Input` attaches; a field of your own attaches it to take focus from `show`. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Focus a field and select its text, for typing a new query over the old. */
export const focusField = (input: HTMLInputElement | null) => {
  input?.focus();
  input?.select();
};

/**
 * Find in the nearest editor, to build your own find bar from. Add `find()` to the editor.
 * `listeners` hear find open, close and change its query while the component is mounted.
 */
export function useFind(listeners: FindListeners = {}): UseFind {
  const view = useEditorView();
  useListeners(listeners);
  const find = useEditorState(findOf, shallowEqual);
  const editable = useEditorState(mode.isEditable);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const run = useCallback(
    (command: Command, source?: ChangeSource) => !!view && command(view.state, source ? (tr) => view.dispatch(markSource(tr, source)) : view.dispatch, view),
    [view],
  );
  const anchor = useMemo(() => (view ? elementAnchor(() => view.dom) : null), [view]);
  // The same functions for as long as the view is, reading the query when they run, so a part that
  // takes only them doesn't draw again as find changes.
  const actions = useMemo(() => {
    const query = () => (view ? findOf(view.state).query : "");
    return {
      setQuery: (next: string, source?: ChangeSource) => void run(search.setQuery(next), source),
      setOption: (option: keyof FindQuery, on: boolean, source?: ChangeSource) => void run(search.setQuery(query(), { [option]: on }), source),
      show: () => {
        if (run(search.openWith(query()))) focusField(inputRef.current);
      },
      next: () => void run(search.next),
      previous: () => void run(search.previous),
      setReplacement: (replacement: string) => void run(search.setReplacement(replacement)),
      replace: () => void run(search.replace),
      replaceAll: () => void run(search.replaceAll),
      close: ({ focus = true, source }: CloseOptions & { source?: ChangeSource | undefined } = {}) => {
        if (run(search.close, source) && focus) view?.focus();
      },
    };
  }, [run, view]);
  return useMemo(
    () => ({ ...find, ...actions, anchor, total: find.matches.length, replaceable: editable && find.matches.length > 0, inputRef }),
    [find, editable, actions, anchor],
  );
}

/** `listeners`, given to the editor while the component is mounted, each calling the latest render's. */
function useListeners({ onOpenChange, onQueryChange }: FindListeners) {
  const latest = useLatest({ onOpenChange, onQueryChange });
  // Only the ones given: each is consulted on every transaction.
  const open = !!onOpenChange;
  const query = !!onQueryChange;
  const extension = useMemo(
    () =>
      open || query
        ? search.listener({
            onOpenChange: open ? (value, details) => latest.current.onOpenChange?.(value, details) : undefined,
            onQueryChange: query ? (value, details) => latest.current.onQueryChange?.(value, details) : undefined,
          })
        : null,
    [open, query],
  );
  useExtension(extension);
}
