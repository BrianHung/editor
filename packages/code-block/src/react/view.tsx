import {
  closeCodeLanguageMenu,
  deleteCodeBlockAt,
  codeLanguageLabel,
  openCodeLanguageMenuAt,
  toggleCodeCaptionAt,
  toggleCodeWrapAt,
} from "@editor-components/code-block";
import { codeLanguageMenuOf } from "#internal";
import { type NodeViewComponentProps, useCopy, useEditable, useEditorState, useEditorView, useNodeProps } from "@editor-components/react";
import { type ComponentType, forwardRef, useCallback } from "react";
import { useCodeBlockLabels } from "./labels";
import { CodeBlockHeader } from "./header";
import { CodeBlockContext, type UseCodeBlock } from "./use-code-block";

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
    label: codeLanguageLabel(language) || labels.plainText,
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
