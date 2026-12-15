import {
  closeCodeLanguageMenu,
  codeLanguageMenuOf,
  deleteCodeBlockAt,
  languageLabel,
  openCodeLanguageMenuAt,
  toggleCodeCaptionAt,
  toggleCodeWrapAt,
} from "@editor-components/code-block";
import { type NodeViewComponentProps, useCopy, useEditable, useEditorState, useEditorView, useNodeProps, Part, type PartProps } from "@editor-components/react";
import { type ComponentType, forwardRef, type MouseEvent, type MouseEventHandler, useCallback } from "react";
import { useCodeBlockLabels } from "./labels";
import { CodeBlockContext, type UseCodeBlock, useCodeBlock } from "./use-code-block";

type ButtonProps = Omit<PartProps<"button">, "type">;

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
  { children, onMouseDown, onClick, render, ...props },
  ref,
) {
  const { label, editable, menuOpen, setMenuOpen } = useCodeBlock();
  const labels = useCodeBlockLabels();
  return (
    <Part render={render}>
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
    </Part>
  );
});

/**
 * Copy (`[data-slot=code-copy]`): the block's text to the clipboard, `data-copied` for a moment
 * after. Children replace its icon, a copy icon that turns to a check.
 */
export const CodeBlockCopyButton = forwardRef<HTMLButtonElement, ButtonProps>(function CodeBlockCopyButton(
  { children, onMouseDown, onClick, render, ...props },
  ref,
) {
  const { copied, copy } = useCodeBlock();
  const labels = useCodeBlockLabels();
  return (
    <Part render={render}>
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
    </Part>
  );
});

/**
 * Wrap (`[data-slot=code-wrap]`), pressed while long lines wrap; none in a read-only editor.
 * Children replace its icon.
 */
export const CodeBlockWrapButton = forwardRef<HTMLButtonElement, ButtonProps>(function CodeBlockWrapButton(
  { children, onMouseDown, onClick, render, ...props },
  ref,
) {
  const { editable, wrap, toggleWrap } = useCodeBlock();
  const labels = useCodeBlockLabels();
  if (!editable) return null;
  return (
    <Part render={render}>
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
    </Part>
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
 * grouped at the end (`[data-slot=code-actions]`). Unstyled but for this package's `styles.css`: compose the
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

/** The code block a view draws, from its node props: what it puts in `CodeBlockContext`. */
function useCodeBlockState(): UseCodeBlock {
  const { node, getPos } = useNodeProps();
  const view = useEditorView();
  const editable = useEditable();
  const labels = useCodeBlockLabels();
  const language: string = node.attrs.language;
  const wrap = !!node.attrs.wrap;
  const captioned = useEditorState((state) => {
    const pos = getPos();
    return pos !== undefined && state.doc.resolve(pos).parent.type.name === "code_figure";
  });
  const menuOpen = useEditorState((state) => {
    const open = codeLanguageMenuOf(state);
    return open !== null && open === getPos();
  });
  const { copied, copy: copyText } = useCopy();
  const setMenuOpen = useCallback(
    (open: boolean) => {
      // A read-only editor shows the language but doesn't change it.
      if (!editable || !view || open === (codeLanguageMenuOf(view.state) === getPos())) return;
      (open ? openCodeLanguageMenuAt(getPos()) : closeCodeLanguageMenu)(view.state, view.dispatch);
    },
    [view, editable, getPos],
  );
  // The block's own text, which a view-less one (`Editor.Static`) has as well as an editor's.
  const text = node.textContent;
  const copy = useCallback(() => copyText(text), [copyText, text]);
  const toggleWrap = useCallback(() => {
    if (editable && view) toggleCodeWrapAt(getPos())(view.state, view.dispatch);
  }, [view, editable, getPos]);
  const toggleCaption = useCallback(() => {
    if (!editable || !view) return;
    toggleCodeCaptionAt(getPos())(view.state, view.dispatch);
    view.focus();
  }, [view, editable, getPos]);
  const remove = useCallback(() => {
    if (!editable || !view) return;
    deleteCodeBlockAt(getPos())(view.state, view.dispatch);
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
    captioned,
    toggleCaption,
    remove,
    getPos,
  };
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
    const value = useCodeBlockState();
    const { node, language, wrap, menuOpen } = value;
    return (
      <pre
        {...props}
        ref={ref}
        data-language={language || undefined}
        data-wrap={wrap ? "" : undefined}
        data-menu-open={menuOpen ? "" : undefined}
        data-line-numbers={numbered ? "" : undefined}
      >
        {/* Outside the code, so it is never copied or edited with it. */}
        <div data-slot="code-header" contentEditable={false}>
          <CodeBlockContext.Provider value={value}>
            <Header />
          </CodeBlockContext.Provider>
        </div>
        {/* Drawn for the eye: the numbers are never read, copied or edited. */}
        {numbered && (
          <div data-slot="code-gutter" aria-hidden contentEditable={false}>
            {lineNumbers(node.textContent)}
          </div>
        )}
        {/* Code isn't prose: no squiggles under its names, as in an editor of code. */}
        <code ref={nodeProps.contentDOMRef} spellCheck={false}>
          {children}
        </code>
        {Preview && (
          <div data-slot="code-preview" contentEditable={false}>
            <CodeBlockContext.Provider value={value}>
              <Preview />
            </CodeBlockContext.Provider>
          </div>
        )}
      </pre>
    );
  });
}
