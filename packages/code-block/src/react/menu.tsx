import { CODE_LANGUAGES, closeCodeLanguageMenu, codeLanguageMenu, languageLabel, setCodeLanguage } from "@editor-components/code-block";
import { elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useMemo } from "react";

/** A language a code block can be in: its id and the name shown for it. */
export interface CodeLanguage {
  id: string;
  label: string;
}

/**
 * The open language menu: its block's language, what can be picked, and where to put it. It has
 * no list of its own: give `languages` to a combobox (Base UI's, or any) that opens while `open`,
 * anchored to `anchor`, and calls `pick`.
 */
export interface UseCodeLanguageMenu {
  open: boolean;
  /** The block's language. */
  language: string;
  /** What can be picked: the given list, with the block's own first if the list lacks it. */
  languages: readonly CodeLanguage[];
  /** Set the block's language, remember it for `onPick`, close, and give the text its focus back. */
  pick: (language: string) => void;
  /** Close. The text gets focus back unless `focusText` is false (a click went elsewhere). */
  close: (focusText?: boolean) => void;
  /** The open block's language button, to position the menu against. */
  anchor: VirtualAnchor | null;
}

/**
 * The language menu open in the nearest `<Editor.Root>`. `languages` is what it offers
 * (`CODE_LANGUAGES` by default); `onPick` hears each choice, to start the next block in it.
 */
export function useCodeLanguageMenu({
  languages = CODE_LANGUAGES,
  onPick,
}: {
  languages?: readonly CodeLanguage[];
  onPick?: (language: string) => void;
} = {}): UseCodeLanguageMenu {
  const view = useEditorView();
  const open = useEditorState(
    (state) => {
      const pos = codeLanguageMenu(state);
      return pos === null ? null : { pos, language: state.doc.nodeAt(pos)?.attrs.language as string };
    },
    (a, b) => a?.pos === b?.pos && a?.language === b?.language,
  );
  const pos = open?.pos ?? null;
  const language = open?.language ?? "";
  // One the list lacks (pasted, or set by an agent) still shows, at the top.
  const offered = useMemo(
    () => (language && !languages.some((l) => l.id === language) ? [{ id: language, label: languageLabel(language) }, ...languages] : languages),
    [languages, language],
  );
  const close = useCallback(
    (focusText = true) => {
      if (!view) return;
      closeCodeLanguageMenu()(view.state, view.dispatch);
      if (focusText) view.focus();
    },
    [view],
  );
  const pick = useCallback(
    (id: string) => {
      if (!view || pos === null) return;
      setCodeLanguage(pos, id)(view.state, view.dispatch);
      closeCodeLanguageMenu()(view.state, view.dispatch);
      onPick?.(id);
      view.focus();
    },
    [view, pos, onPick],
  );
  const anchor = useMemo(() => {
    if (!view || pos === null) return null;
    return elementAnchor(() => {
      const dom = view.isDestroyed ? null : view.nodeDOM(pos);
      return dom instanceof Element ? dom.querySelector("[data-slot=code-language]") : null;
    }, view.dom);
  }, [view, pos]);
  return { open: pos !== null, language, languages: offered, pick, close, anchor };
}
