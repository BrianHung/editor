import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import {
  closeCodeLanguageMenu,
  codeCaptionOf,
  codeLanguageMenu,
  codeLanguageOf,
  deleteCodeBlock,
  languageLabel,
  openCodeLanguageMenu,
  setCodeCaption,
  toggleCodeWrap,
} from "@editor-components/code-block";
import type { Node } from "prosemirror-model";
import {
  type ButtonHTMLAttributes,
  type ComponentType,
  createContext,
  forwardRef,
  type MouseEvent,
  type MouseEventHandler,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/** The words a code block's header and caption say. */
export interface CodeBlockLabels {
  /** The language button's text for a block with no language. */
  plainText: string;
  /** Before the language, for screen readers: "Language: TypeScript". */
  language: string;
  copy: string;
  wrap: string;
  caption: string;
  captionPlaceholder: string;
}

/** The English labels. */
export const defaultCodeBlockLabels: CodeBlockLabels = {
  plainText: "Plain text",
  language: "Language",
  copy: "Copy code",
  wrap: "Wrap code",
  caption: "Caption",
  captionPlaceholder: "Write a caption…",
};

/** Other words for code blocks: wrap the editor in `<CodeBlockLabels.Provider value={…}>`. */
export const CodeBlockLabels = createContext<CodeBlockLabels>(defaultCodeBlockLabels);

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

const Context = createContext<UseCodeBlock | null>(null);

/** The code block a header is in; for building your own header. */
export function useCodeBlock(): UseCodeBlock {
  const context = useContext(Context);
  if (!context) throw new Error("useCodeBlock must be inside a code block's header or preview.");
  return context;
}

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type">;

// Pressing a header button leaves the selection, and focus, in the code. Handlers given (a
// tooltip's) run too.
const keepFocus = (onMouseDown?: MouseEventHandler<HTMLButtonElement>) => (e: MouseEvent<HTMLButtonElement>) => {
  e.preventDefault();
  onMouseDown?.(e);
};
const then = (onClick: MouseEventHandler<HTMLButtonElement> | undefined, action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  onClick?.(e);
  action();
};

/**
 * The block's language (`[data-slot=code-language]`), which opens its language menu: disabled in a
 * read-only editor. Children replace the label (a chevron after it, say).
 */
export const CodeBlockLanguageButton = forwardRef<HTMLButtonElement, ButtonProps>(function CodeBlockLanguageButton(
  { children, onMouseDown, onClick, ...props },
  ref,
) {
  const { label, editable, menuOpen, setMenuOpen } = useCodeBlock();
  const labels = useContext(CodeBlockLabels);
  return (
    <button
      type="button"
      data-slot="code-language"
      aria-label={`${labels.language}: ${label}`}
      aria-haspopup="dialog"
      aria-expanded={menuOpen}
      aria-disabled={editable ? undefined : true}
      {...props}
      onMouseDown={keepFocus(onMouseDown)}
      ref={ref}
      onClick={then(onClick, () => setMenuOpen(!menuOpen))}
    >
      {children ?? label}
    </button>
  );
});

/**
 * Copy (`[data-slot=code-copy]`): the block's text to the clipboard, `data-copied` for a moment
 * after. Children replace its icon, a copy icon that turns to a check.
 */
export const CodeBlockCopyButton = forwardRef<HTMLButtonElement, ButtonProps>(function CodeBlockCopyButton({ children, onMouseDown, onClick, ...props }, ref) {
  const { copied, copy } = useCodeBlock();
  const labels = useContext(CodeBlockLabels);
  return (
    <button
      type="button"
      data-slot="code-copy"
      data-copied={copied ? "" : undefined}
      aria-label={labels.copy}
      {...props}
      onMouseDown={keepFocus(onMouseDown)}
      ref={ref}
      onClick={then(onClick, copy)}
    >
      {children ?? (copied ? <Icon d={CHECK} /> : <Icon d={COPY} />)}
    </button>
  );
});

/**
 * Wrap (`[data-slot=code-wrap]`), pressed while long lines wrap; none in a read-only editor.
 * Children replace its icon.
 */
export const CodeBlockWrapButton = forwardRef<HTMLButtonElement, ButtonProps>(function CodeBlockWrapButton({ children, onMouseDown, onClick, ...props }, ref) {
  const { editable, wrap, toggleWrap } = useCodeBlock();
  const labels = useContext(CodeBlockLabels);
  if (!editable) return null;
  return (
    <button
      type="button"
      data-slot="code-wrap"
      aria-label={labels.wrap}
      aria-pressed={wrap}
      {...props}
      onMouseDown={keepFocus(onMouseDown)}
      ref={ref}
      onClick={then(onClick, toggleWrap)}
    >
      {children ?? <Icon d={WRAP} />}
    </button>
  );
});

const COPY =
  "M5.5 5.5V3.75c0-.69.56-1.25 1.25-1.25h5.5c.69 0 1.25.56 1.25 1.25v5.5c0 .69-.56 1.25-1.25 1.25H10.5M3.75 5.5h5.5c.69 0 1.25.56 1.25 1.25v5.5c0 .69-.56 1.25-1.25 1.25h-5.5c-.69 0-1.25-.56-1.25-1.25v-5.5c0-.69.56-1.25 1.25-1.25Z";
const CHECK = "m3.5 8.5 3 3 6-7";
const WRAP = "M2.5 4h11M2.5 8h9a2 2 0 0 1 0 4H8.5m1.5-1.75L8.25 12 10 13.75M2.5 12h3";

function Icon({ d }: { d: string }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}

/**
 * The header's default: the language at the start, which opens the language menu, and Copy and Wrap
 * grouped at the end (`[data-slot=code-actions]`). Unstyled but for `content.css`: compose the
 * parts, `CodeBlockLanguageButton`, `CodeBlockCopyButton` and `CodeBlockWrapButton`, for your own.
 */
export function CodeBlockHeader() {
  return (
    <>
      <CodeBlockLanguageButton />
      <span data-slot="code-actions">
        <CodeBlockCopyButton />
        <CodeBlockWrapButton />
      </span>
    </>
  );
}

/** The numbers down a code block's gutter, one a line: "1\n2\n3". */
const lineNumbers = (text: string) => Array.from({ length: text.split("\n").length }, (_, i) => i + 1).join("\n");

/**
 * A code block with a header over it, drawing `Header` there, and `Preview` under the code when
 * given (a diagram drawn from it); with `numbered`, a gutter of line numbers before the code. See
 * `defineCodeBlockViews`.
 */
export function codeBlockView(Header: ComponentType = CodeBlockHeader, Preview?: ComponentType, numbered = false) {
  return forwardRef<HTMLPreElement, NodeViewComponentProps>(function CodeBlockView({ nodeProps, children, ...props }, ref) {
    const { node, getPos, contentDOMRef } = nodeProps;
    const view = useEditorView();
    const editable = useEditable();
    const labels = useContext(CodeBlockLabels);
    const language = codeLanguageOf(node);
    const wrap = !!node.attrs.wrap;
    const caption = codeCaptionOf(node);
    const menuOpen = useEditorState((state) => {
      const open = codeLanguageMenu(state);
      return open !== null && open === getPos();
    });
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const setMenuOpen = useCallback(
      (open: boolean) => {
        // A read-only editor shows the language but doesn't change it.
        if (!editable || !view || open === (codeLanguageMenu(view.state) === getPos())) return;
        (open ? openCodeLanguageMenu(getPos()) : closeCodeLanguageMenu())(view.state, view.dispatch);
      },
      [view, editable, getPos],
    );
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
    return (
      <pre
        {...props}
        ref={ref}
        data-language={language || undefined}
        data-wrap={wrap ? "" : undefined}
        data-captioned={caption === null ? undefined : ""}
        data-menu-open={menuOpen ? "" : undefined}
        data-line-numbers={numbered ? "" : undefined}
      >
        {/* Outside the code, so it is never copied or edited with it. */}
        <div data-slot="code-header" contentEditable={false}>
          <Context.Provider value={value}>
            <Header />
          </Context.Provider>
        </div>
        {/* Drawn for the eye: the numbers are never read, copied or edited. */}
        {numbered && (
          <div data-slot="code-gutter" aria-hidden contentEditable={false}>
            {lineNumbers(node.textContent)}
          </div>
        )}
        {/* Code isn't prose: no squiggles under its names, as in an editor of code. */}
        <code ref={contentDOMRef} spellCheck={false}>
          {children}
        </code>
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
