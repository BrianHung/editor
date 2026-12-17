import { isDOMElement } from "@editor-components/core/internal";
import { closeCodeLanguageMenu, codeBlockAttrsOf, type CodeLanguage, codeLanguageLabel, codeLanguages, setCodeLanguage } from "@editor-components/code-block";
import { codeLanguageMenuOf } from "#internal";
import { type CloseOptions, elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useMemo } from "react";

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
  /** Close. The text gets focus back unless `focus` is false (a click went elsewhere). */
  close: (options?: CloseOptions) => void;
  /** The open block's language button, to position the menu against. */
  anchor: VirtualAnchor | null;
}

/** Options for `useCodeLanguageMenu`. */
export interface UseCodeLanguageMenuOptions {
  /** What the menu offers. Default `codeLanguages`. */
  languages?: readonly CodeLanguage[] | undefined;
  /** Hears each choice, to start the next block in it. */
  onPick?: ((language: string) => void) | undefined;
}

/** The language menu open in the nearest `<Editor.Root>`. */
export function useCodeLanguageMenu({ languages = codeLanguages, onPick }: UseCodeLanguageMenuOptions = {}): UseCodeLanguageMenu {
  const view = useEditorView();
  const open = useEditorState(
    (state) => {
      const pos = codeLanguageMenuOf(state);
      const node = pos === null ? null : state.doc.nodeAt(pos);
      return pos === null || !node ? null : { pos, language: codeBlockAttrsOf(node).language };
    },
    (a, b) => a?.pos === b?.pos && a?.language === b?.language,
  );
  const pos = open?.pos ?? null;
  const language = open?.language ?? "";
  // One the list lacks (pasted, or set by an agent) still shows, at the top.
  const offered = useMemo(
    () => (language && !languages.some((l) => l.id === language) ? [{ id: language, label: codeLanguageLabel(language) }, ...languages] : languages),
    [languages, language],
  );
  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view) return;
      closeCodeLanguageMenu(view.state, view.dispatch);
      if (focus) view.focus();
    },
    [view],
  );
  const pick = useCallback(
    (id: string) => {
      if (!view || pos === null) return;
      setCodeLanguage(id, pos)(view.state, view.dispatch);
      closeCodeLanguageMenu(view.state, view.dispatch);
      onPick?.(id);
      view.focus();
    },
    [view, pos, onPick],
  );
  const anchor = useMemo(() => {
    if (!view || pos === null) return null;
    return elementAnchor(() => {
      const dom = view.isDestroyed ? null : view.nodeDOM(pos);
      return isDOMElement(dom) ? dom.querySelector("[data-slot=code-language]") : null;
    }, view.dom);
  }, [view, pos]);
  return { open: pos !== null, language, languages: offered, pick, close, anchor };
}
