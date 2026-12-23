import { codeBlock } from "@editor-components/code-block";
import { codeLanguageMenuOf } from "#internal";
import { type NodeViewComponentProps, useCopy, useEditable, useEditorState, useEditorView, useNodeProps, usePhrase } from "@editor-components/react";
import { useMergedRef } from "@editor-components/react/utils";
import { useNodePos } from "@handlewithcare/react-prosemirror";
import { type ComponentType, forwardRef, useCallback } from "react";
import { CodeBlockContext, type UseCodeBlock } from "./use-code-block";
import { CopyButton, LanguageButton, WrapButton } from "./parts";

/**
 * The header `codeBlock.views` draws by default: the language at the start, which opens the
 * language menu, and Copy and Wrap grouped at the end (`[data-slot=code-actions]`). Unstyled but for
 * this package's `styles.css`: compose the parts, `CodeBlock.LanguageButton`, `CodeBlock.CopyButton`
 * and `CodeBlock.WrapButton`, for your own.
 */
export function CodeBlockHeader() {
  return (
    <>
      <LanguageButton />
      <span data-slot="code-actions">
        <CopyButton />
        <WrapButton />
      </span>
    </>
  );
}

/** The code block a view draws, from its node props: what it puts in `CodeBlockContext`. */
function useCodeBlockState(): UseCodeBlock {
  const { node, getPos } = useNodeProps();
  const view = useEditorView();
  const editable = useEditable();
  const say = usePhrase();
  const { language, wrap } = codeBlock.attrsOf(node);
  // `getPos` is for effects and handlers; what renders reads the position as a value.
  const pos = useNodePos();
  const captioned = useEditorState((state) => pos !== undefined && state.doc.resolve(pos).parent.type.name === "code_figure");
  const menuOpen = useEditorState((state) => {
    const open = codeLanguageMenuOf(state);
    return open !== null && open === pos;
  });
  const { copied, copy: copyText } = useCopy();
  const setMenuOpen = useCallback(
    (open: boolean) => {
      // A read-only editor shows the language but doesn't change it.
      if (!editable || !view || open === (codeLanguageMenuOf(view.state) === getPos())) return;
      (open ? codeBlock.openLanguageMenuAt(getPos()) : codeBlock.closeLanguageMenu)(view.state, view.dispatch);
    },
    [view, editable, getPos],
  );
  // The block's own text, which a view-less one (`Editor.Static`) has as well as an editor's.
  const text = node.textContent;
  const copy = useCallback(() => copyText(text), [copyText, text]);
  const toggleWrap = useCallback(() => {
    if (editable && view) codeBlock.toggleWrapAt(getPos())(view.state, view.dispatch);
  }, [view, editable, getPos]);
  const toggleCaption = useCallback(() => {
    if (!editable || !view) return;
    codeBlock.toggleCaptionAt(getPos())(view.state, view.dispatch);
    view.focus();
  }, [view, editable, getPos]);
  const remove = useCallback(() => {
    if (!editable || !view) return;
    codeBlock.removeAt(getPos())(view.state, view.dispatch);
    view.focus();
  }, [view, editable, getPos]);
  return {
    node,
    language,
    label: codeBlock.languageLabel(language) || say("Plain text"),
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
 * `codeBlock.views`.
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

/**
 * A code block's caption, the `figcaption` under its code: the document's text, edited as any text
 * is. Empty, it shows "Write a caption…" as `data-placeholder`.
 */
export const CodeCaptionView = forwardRef<HTMLElement, NodeViewComponentProps>(function CodeCaptionView({ nodeProps, children, ...props }, ref) {
  const say = usePhrase();
  const empty = !nodeProps.node.content.size;
  const { contentDOMRef } = nodeProps;
  // The figcaption is both the node's element and the one that holds its text.
  const element = useMergedRef(contentDOMRef, ref);
  return (
    <figcaption {...props} ref={element} data-placeholder={empty ? say("Write a caption…") : undefined}>
      {children}
    </figcaption>
  );
});
