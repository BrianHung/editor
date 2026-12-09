import { closeDatePicker, type DateOptions, datePickerOf, setMentionDate } from "@editor-components/mentions";
import { elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useMemo } from "react";

/** Options for `useDatePicker`. */
export interface UseDatePickerOptions extends Pick<DateOptions, "locale"> {}

/** The date mention whose picker is open, and what can be done to it; what a date picker is built from. */
export interface UseDatePicker {
  /** A date mention's picker is open. */
  open: boolean;
  /** Its day, as ISO 8601, or null while none is open. */
  date: string | null;
  /** Point it at another day, given as ISO 8601, and close the picker, focus back in the text. */
  setDate: (date: string) => void;
  /** Close it. The text gets focus back unless `focusText` is false (a click went elsewhere). */
  close: (focusText?: boolean) => void;
  /** The open mention, to position a popover against. */
  anchor: VirtualAnchor | null;
}

/** The date picker of the nearest `<Editor.Root>`, opened by a click on a date mention or by `/date`. Needs `defineMentions()`. */
export function useDatePicker({ locale }: UseDatePickerOptions = {}): UseDatePicker {
  const view = useEditorView();
  const picker = useEditorState(
    (state) => datePickerOf(state),
    (a, b) => a?.pos === b?.pos && a?.date === b?.date,
  );
  const pos = picker?.pos ?? null;
  const close = useCallback(
    (focusText = true) => {
      if (!view || !closeDatePicker()(view.state, view.dispatch)) return;
      if (focusText) view.focus();
    },
    [view],
  );
  const setDate = useCallback(
    (date: string) => {
      if (!view || pos === null) return;
      setMentionDate(pos, date, { locale })(view.state, view.dispatch);
      close();
    },
    [view, pos, locale, close],
  );
  const anchor = useMemo(() => {
    if (!view || pos === null) return null;
    return elementAnchor(() => {
      const dom = view.isDestroyed ? null : view.nodeDOM(pos);
      return dom instanceof Element ? dom : null;
    }, view.dom);
  }, [view, pos]);
  return { open: !!picker, date: picker?.date ?? null, setDate, close, anchor };
}
