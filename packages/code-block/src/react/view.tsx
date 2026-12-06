import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { codeLanguageMenu, deleteCodeBlock, languageLabel, setCodeCaption, toggleCodeLanguageMenu, toggleCodeWrap } from "@editor-components/code-block";
import type { Node } from "prosemirror-model";
import { type ComponentType, createContext, forwardRef, type Ref, useCallback, useContext, useEffect, useRef, useState } from "react";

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
  toggleMenu: () => void;
  /** Its text went to the clipboard in the last moment, for a "Copied" label. */
  copied: boolean;
  copy: () => void;
  /** Its long lines wrap rather than scroll. */
  wrap: boolean;
  toggleWrap: () => void;
  /** Its caption, or null for none; `toggleCaption` starts an empty one or takes it away. */
  caption: string | null;
  toggleCaption: () => void;
  /** Delete the block, leaving the cursor where it was. Does nothing in a read-only editor. */
  remove: () => void;
  /** Where the block is now, for commands of your own: a menu's. */
  getPos: () => number;
}

const Context = createContext<UseCodeBlock | null>(null);

/** The code block a header is in; for building your own header. */
export function useCodeBlock(): UseCodeBlock {
  const context = useContext(Context);
  if (!context) throw new Error("useCodeBlock must be inside a code block's header or preview.");
  return context;
}

/**
 * The header's default: the language, which opens the language menu, Copy, and Wrap. Unstyled:
 * style `[data-slot=code-header]`, `[data-slot=code-language]`, `[data-slot=code-copy]` and
 * `[data-slot=code-wrap]`.
 */
export function CodeBlockHeader() {
  const { label, editable, menuOpen, toggleMenu, copied, copy, wrap, toggleWrap } = useCodeBlock();
  return (
    <>
      <button
        type="button"
        data-slot="code-language"
        aria-label={`Language: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        aria-disabled={editable ? undefined : true}
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggleMenu}
      >
        {label}
      </button>
      <button
        type="button"
        data-slot="code-copy"
        data-copied={copied ? "" : undefined}
        aria-label="Copy code"
        onMouseDown={(e) => e.preventDefault()}
        onClick={copy}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      {editable && (
        <button type="button" data-slot="code-wrap" aria-label="Wrap code" aria-pressed={wrap} onMouseDown={(e) => e.preventDefault()} onClick={toggleWrap}>
          Wrap
        </button>
      )}
    </>
  );
}

/**
 * A code block with a header over it, drawing `Header` there, and `Preview` under the code when
 * given (a diagram drawn from it); see `defineCodeBlockView`.
 */
export function codeBlockView(Header: ComponentType = CodeBlockHeader, Preview?: ComponentType) {
  return forwardRef<HTMLPreElement, NodeViewComponentProps>(function CodeBlockView({ nodeProps, children, ...props }, ref) {
    const { node, getPos, contentDOMRef } = nodeProps;
    const view = useEditorView();
    const editable = useEditable();
    const language = node.attrs.language as string;
    const wrap = !!node.attrs.wrap;
    const caption = (node.attrs.caption as string | null | undefined) ?? null;
    const menuOpen = useEditorState((state) => {
      const open = codeLanguageMenu(state);
      return open !== null && open === getPos();
    });
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const toggleMenu = useCallback(() => {
      // A read-only editor shows the language but doesn't change it.
      if (editable && view) toggleCodeLanguageMenu(getPos())(view.state, view.dispatch);
    }, [view, editable, getPos]);
    const copy = useCallback(() => {
      const text = view?.state.doc.nodeAt(getPos())?.textContent ?? "";
      navigator.clipboard?.writeText(text).then(
        () => {
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 1500);
        },
        // Refused (no permission, or the page isn't focused): nothing was copied, so nothing shows.
        () => {},
      );
    }, [view, getPos]);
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
    const value: UseCodeBlock = {
      node,
      language,
      label: languageLabel(language) || "Plain text",
      editable,
      menuOpen,
      toggleMenu,
      copied,
      copy,
      wrap,
      toggleWrap,
      caption,
      toggleCaption,
      remove,
      getPos,
    };
    return (
      <pre
        {...props}
        ref={ref}
        data-language={language || undefined}
        data-wrap={wrap ? "" : undefined}
        data-captioned={caption === null ? undefined : ""}
        data-menu-open={menuOpen ? "" : undefined}
      >
        {/* Outside the code, so it is never copied or edited with it. */}
        <div data-slot="code-header" contentEditable={false}>
          <Context.Provider value={value}>
            <Header />
          </Context.Provider>
        </div>
        <code ref={contentDOMRef as Ref<HTMLElement>}>{children}</code>
        {Preview && (
          <div data-slot="code-preview" contentEditable={false}>
            <Context.Provider value={value}>
              <Preview />
            </Context.Provider>
          </div>
        )}
      </pre>
    );
  });
}
