import type { Node } from "prosemirror-model";
import { createContext, useContext, useCallback, useMemo } from "react";
import { type CodeLanguage, codeBlock } from "@editor-components/code-block";
import { codeLanguageMenuOf } from "#internal";
import { type CloseOptions, elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { type ChangeListener, type ChangeSource, changeDetails, editorError, isDOMElement, markSource } from "@editor-components/core";
import type { Transaction } from "prosemirror-state";

/** A code block, as its header and preview read it. */
export interface UseCodeBlock {
  /** The block itself: its text and attributes. */
  node: Node;
  /** Its language id ('' for plain text), and what the header calls it. */
  language: string;
  label: string;
  /** The language can be changed: false in a read-only editor. */
  editable: boolean;
  /** Its language menu is open. */
  menuOpen: boolean;
  /** Open or close its language menu. Does nothing in a read-only editor. */
  setMenuOpen: (open: boolean) => void;
  /** Its text went to the clipboard in the last moment, for a "Copied" label. */
  copied: boolean;
  copy: () => void;
  /** Its long lines wrap rather than scroll. */
  wrap: boolean;
  toggleWrap: () => void;
  /** It has a caption (it is in a `code_figure`). `toggleCaption` goes to its caption, starting one, or back to the code, taking an empty one away. */
  captioned: boolean;
  toggleCaption: () => void;
  /** Delete the block, putting the cursor in the block that takes its place. Does nothing in a read-only editor. */
  remove: () => void;
  /** Where the block is now, for commands of your own: a menu's. */
  getPos: () => number;
}

/** The code block a header or preview is in, from its view. */
export const CodeBlockContext = createContext<UseCodeBlock | null>(null);

/** The code block a header is in; for building your own header. */
export function useCodeBlock(): UseCodeBlock {
  const context = useContext(CodeBlockContext);
  if (!context) throw editorError("code-block/outside-block", "useCodeBlock must be inside a code block's header or preview.");
  return context;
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
  /**
   * Set the block's language, tell `onPick`, close, and give the text its focus back; `source` says
   * why (a combobox's change details). `onPick` canceling it leaves the block and the menu as they were.
   */
  pick: (language: string, source?: ChangeSource) => void;
  /** Close. The text gets focus back unless `focus` is false (a click went elsewhere). */
  close: (options?: CloseOptions) => void;
  /** The open block's language button, to position the menu against. */
  anchor: VirtualAnchor | null;
}

/** Options for `useCodeLanguageMenu`. */
export interface UseCodeLanguageMenuOptions {
  /** What the menu offers. Default `codeBlock.languages`. */
  languages?: readonly CodeLanguage[] | undefined;
  /** Hears each choice, before it is set, to start the next block in it; `details.cancel()` refuses it. */
  onPick?: ChangeListener<string> | undefined;
}

/** The language menu open in the nearest `<Editor.Root>`. */
export function useCodeLanguageMenu({ languages = codeBlock.languages, onPick }: UseCodeLanguageMenuOptions = {}): UseCodeLanguageMenu {
  const view = useEditorView();
  const open = useEditorState(
    (state) => {
      const pos = codeLanguageMenuOf(state);
      const node = pos === null ? null : state.doc.nodeAt(pos);
      return pos === null || !node ? null : { pos, language: codeBlock.attrsOf(node).language };
    },
    (a, b) => a?.pos === b?.pos && a?.language === b?.language,
  );
  const pos = open?.pos ?? null;
  const language = open?.language ?? "";
  // One the list lacks (pasted, or set by an agent) still shows, at the top.
  const offered = useMemo(
    () => (language && !languages.some((l) => l.id === language) ? [{ id: language, label: codeBlock.languageLabel(language) }, ...languages] : languages),
    [languages, language],
  );
  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view) return;
      codeBlock.closeLanguageMenu(view.state, view.dispatch);
      if (focus) view.focus();
    },
    [view],
  );
  const pick = useCallback(
    (id: string, source: ChangeSource = { reason: "imperative" }) => {
      if (!view || pos === null) return;
      const details = changeDetails(source);
      onPick?.(id, details);
      if (details.isCanceled) return;
      const dispatch = (tr: Transaction) => view.dispatch(markSource(tr, source));
      codeBlock.setLanguage(id, pos)(view.state, dispatch);
      codeBlock.closeLanguageMenu(view.state, dispatch);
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
