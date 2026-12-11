import {
  codeCaptionOf,
  codeLanguageMenuOf,
  codeLanguageOf,
  closeCodeLanguageMenu,
  deleteCodeBlock,
  openCodeLanguageMenu,
  setCodeCaption,
  toggleCodeWrap,
} from "@editor-components/code-block";
import { languageLabel } from "#internal";
import { useEditable, useEditorState, useEditorView, useNodeProps } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CodeBlockLabels } from "./labels";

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
  /** Its caption, or null for none; `toggleCaption` starts an empty one or takes it away. */
  caption: string | null;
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
  if (!context) throw new Error("useCodeBlock must be inside a code block's header or preview.");
  return context;
}

/** @internal The code block a view draws, from its node props: what its view puts in `CodeBlockContext`. */
export function useCodeBlockState(): UseCodeBlock {
  const { node, getPos } = useNodeProps();
  const view = useEditorView();
  const editable = useEditable();
  const labels = useContext(CodeBlockLabels);
  const language = codeLanguageOf(node);
  const wrap = !!node.attrs.wrap;
  const caption = codeCaptionOf(node);
  const menuOpen = useEditorState((state) => {
    const open = codeLanguageMenuOf(state);
    return open !== null && open === getPos();
  });
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const setMenuOpen = useCallback(
    (open: boolean) => {
      // A read-only editor shows the language but doesn't change it.
      if (!editable || !view || open === (codeLanguageMenuOf(view.state) === getPos())) return;
      (open ? openCodeLanguageMenu(getPos()) : closeCodeLanguageMenu())(view.state, view.dispatch);
    },
    [view, editable, getPos],
  );
  // The block's own text, which a view-less one (`Editor.Static`) has as well as an editor's.
  const text = node.textContent;
  const copy = useCallback(() => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      },
      // Refused (no permission, or the page isn't focused): nothing was copied, so nothing shows.
      () => {},
    );
  }, [text]);
  const toggleWrap = useCallback(() => {
    if (editable && view) toggleCodeWrap(getPos())(view.state, view.dispatch);
  }, [view, editable, getPos]);
  const toggleCaption = useCallback(() => {
    if (editable && view) setCodeCaption(caption === null ? "" : null, getPos())(view.state, view.dispatch);
  }, [view, editable, getPos, caption]);
  const remove = useCallback(() => {
    if (!editable || !view) return;
    deleteCodeBlock(getPos())(view.state, view.dispatch);
    view.focus();
  }, [view, editable, getPos]);
  return {
    node,
    language,
    label: languageLabel(language) || labels.plainText,
    editable,
    menuOpen,
    setMenuOpen,
    copied,
    copy,
    wrap,
    toggleWrap,
    caption,
    toggleCaption,
    remove,
    getPos,
  };
}
