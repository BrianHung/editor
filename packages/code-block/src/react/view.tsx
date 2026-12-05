import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { codeLanguageMenu, languageLabel, toggleCodeLanguageMenu } from "@editor-components/code-block";
import { type ComponentType, createContext, forwardRef, type Ref, useCallback, useContext, useEffect, useRef, useState } from "react";

/** A code block, as its header reads it. */
export interface UseCodeBlock {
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
}

const Context = createContext<UseCodeBlock | null>(null);

/** The code block a header is in; for building your own header. */
export function useCodeBlock(): UseCodeBlock {
  const context = useContext(Context);
  if (!context) throw new Error("useCodeBlock must be inside a code block's header.");
  return context;
}

/**
 * The header's default: the language, which opens the language menu, and Copy. Unstyled: style
 * `[data-slot=code-header]`, `[data-slot=code-language]` and `[data-slot=code-copy]`.
 */
export function CodeBlockHeader() {
  const { label, editable, menuOpen, toggleMenu, copied, copy } = useCodeBlock();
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
    </>
  );
}

/** A code block with a header over it, drawing `Header` there; see `defineCodeBlockView`. */
export function codeBlockView(Header: ComponentType = CodeBlockHeader) {
  return forwardRef<HTMLPreElement, NodeViewComponentProps>(function CodeBlockView({ nodeProps, children, ...props }, ref) {
    const { node, getPos, contentDOMRef } = nodeProps;
    const view = useEditorView();
    const editable = useEditable();
    const language = node.attrs.language as string;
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
    return (
      <pre {...props} ref={ref} data-language={language || undefined} data-menu-open={menuOpen ? "" : undefined}>
        {/* Outside the code, so it is never copied or edited with it. */}
        <div data-slot="code-header" contentEditable={false}>
          <Context.Provider value={{ language, label: languageLabel(language) || "Plain text", editable, menuOpen, toggleMenu, copied, copy }}>
            <Header />
          </Context.Provider>
        </div>
        <code ref={contentDOMRef as Ref<HTMLElement>}>{children}</code>
      </pre>
    );
  });
}
