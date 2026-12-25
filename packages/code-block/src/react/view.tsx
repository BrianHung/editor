import { codeBlock } from "@editor-components/code-block";
import { codeLanguageMenuOf } from "#internal";
import {
  joinProps,
  type NodeViewComponentProps,
  useCopy,
  useEditable,
  useEditorState,
  useEditorView,
  useNodeAttributes,
  useNodeParts,
  useNodeProps,
  usePhrase,
} from "@editor-components/react";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";
import { useNodePos } from "@handlewithcare/react-prosemirror";
import { type ComponentType, type CSSProperties, forwardRef, useCallback } from "react";
import { CodeBlockContext, type UseCodeBlock, useCodeBlock } from "./use-code-block";
import { CopyButton, LanguageButton, WrapButton } from "./parts";

/**
 * The header `codeBlock.views` draws by default: the language at the start, which opens the
 * language menu, and Copy and Wrap grouped at the end (`[data-slot=code-actions]`). Unstyled: give
 * them classes through `nodeAttributes` (`"code-header"`, `"code-actions"`), or compose the parts,
 * `CodeBlock.LanguageButton`, `CodeBlock.CopyButton` and `CodeBlock.WrapButton`, for your own.
 */
export function CodeBlockHeader() {
  const part = useNodeParts(useCodeBlock().node);
  return (
    <>
      <LanguageButton />
      <span {...part("code-actions")}>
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
    const header = useNodeAttributes("code-header", node);
    const gutter = useNodeAttributes("code-gutter", node);
    const code = useNodeAttributes("code-text", node);
    const preview = useNodeAttributes("code-preview", node);
    return (
      <pre
        {...joinProps(props, useNodeAttributes("code_block", node))}
        ref={ref}
        data-language={language || undefined}
        data-wrap={wrap ? "" : undefined}
        data-menu-open={menuOpen ? "" : undefined}
        data-line-numbers={numbered ? "" : undefined}
      >
        {/* Outside the code, so it is never copied or edited with it; a press on it reaches the text
            under it, all but its buttons'. */}
        <div {...joinProps({ style: HEADER }, header)} data-slot="code-header" contentEditable={false}>
          <CodeBlockContext.Provider value={value}>
            <Header />
          </CodeBlockContext.Provider>
        </div>
        {/* Drawn for the eye: the numbers are never read, copied or edited; wrapped lines have none. */}
        {numbered && !wrap && (
          <div {...joinProps({ style: GUTTER }, gutter)} data-slot="code-gutter" aria-hidden contentEditable={false}>
            {lineNumbers(node.textContent)}
          </div>
        )}
        {/* Code isn't prose: no squiggles under its names, as in an editor of code. Unwrapped, a line
            runs on, and a long name breaks anywhere rather than widen the block when it wraps. */}
        <code {...joinProps({ style: wrap ? undefined : UNWRAPPED }, code)} ref={nodeProps.contentDOMRef} data-slot="code-text" spellCheck={false}>
          {children}
        </code>
        {Preview && (
          <div {...joinProps({ style: CHROME }, preview)} data-slot="code-preview" contentEditable={false}>
            <CodeBlockContext.Provider value={value}>
              <Preview />
            </CodeBlockContext.Provider>
          </div>
        )}
      </pre>
    );
  });
}

/** What a block draws besides its code: text that wraps, and is never selected with the code. */
const CHROME: CSSProperties = { whiteSpace: "normal", userSelect: "none", WebkitUserSelect: "none" };
const HEADER: CSSProperties = { ...CHROME, pointerEvents: "none" };
const GUTTER: CSSProperties = { whiteSpace: "pre", userSelect: "none", WebkitUserSelect: "none" };
const UNWRAPPED: CSSProperties = { whiteSpace: "pre", overflowWrap: "anywhere" };

/**
 * A code block's caption, the `figcaption` under its code: the document's text, edited as any text
 * is. Empty, it shows "Write a caption…" as `data-placeholder`.
 */
export const CodeCaptionView = forwardRef<HTMLElement, NodeViewComponentProps>(function CodeCaptionView({ nodeProps, children, ...props }, ref) {
  const say = usePhrase();
  const empty = !nodeProps.node.content.size;
  const { contentDOMRef } = nodeProps;
  // The figcaption is both the node's element and the one that holds its text.
  const element = useMergedDOMRefs(contentDOMRef, ref);
  return (
    <figcaption {...props} ref={element} data-placeholder={empty ? say("Write a caption…") : undefined}>
      {children}
    </figcaption>
  );
});
