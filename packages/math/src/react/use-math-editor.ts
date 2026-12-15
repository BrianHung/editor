import { isDOMElement } from "@editor-components/core";
import { closeMath, closeMathTo, type MathExit, mathEditingOf, setMathSource } from "@editor-components/math";
import { elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { useCallback, useMemo } from "react";
import { renderMath } from "./render";
import { useKatex } from "./use-katex";

/** How `UseMathEditor.close` closes the equation. */
export interface MathCloseOptions {
  /** Where the cursor goes: by default after an inline equation, onto a block one. */
  exit?: MathExit;
  /** Give the text its focus back. Default true; false when a click went elsewhere. */
  focus?: boolean;
}

/** The equation open in a popover and what can be done to it; what `MathEditor`'s parts are built from. */
export interface UseMathEditor {
  /** An equation is open, edited in a popover (with `defineMath({ edit: "in-place" })`, never). */
  open: boolean;
  /** Its TeX source. */
  latex: string;
  /** It is a block equation. */
  block: boolean;
  /** KaTeX's message when the source doesn't parse; the equation shows it's invalid until it does. */
  error: string | null;
  /** Change the source; the equation previews it. Each change is an edit, undone with ⌘Z. */
  setLatex: (latex: string) => void;
  /** Close it, the cursor going to `exit`. The text gets its focus back unless `focus` is false. */
  close: (options?: MathCloseOptions) => void;
  /** The open equation, to position a popover against (Base UI's `anchor`, Floating UI's reference). */
  anchor: VirtualAnchor | null;
}

/** The equation open in a popover in the nearest `<Editor.Root>`, to build your own editor from. */
export function useMathEditor(): UseMathEditor {
  const view = useEditorView();
  const editing = useEditorState((state) => {
    const open = mathEditingOf(state);
    return open?.edit === "popover" ? open : null;
  });
  const pos = editing?.pos ?? null;
  const latex = editing?.latex ?? "";
  const block = !!editing?.block;
  const ready = useKatex();
  const error = ready && latex.trim() ? (renderMath(latex, block)?.error ?? null) : null;
  const close = useCallback(
    ({ exit, focus = true }: MathCloseOptions = {}) => {
      if (!view || !(exit ? closeMathTo(exit) : closeMath)(view.state, view.dispatch)) return;
      if (focus) view.focus();
    },
    [view],
  );
  return {
    open: !!editing,
    latex,
    block,
    error,
    setLatex: useCallback((next: string) => void (view && setMathSource(next)(view.state, view.dispatch)), [view]),
    close,
    anchor: useMemo(() => {
      if (!view || pos === null) return null;
      return elementAnchor(() => {
        const dom = view.isDestroyed ? null : view.nodeDOM(pos);
        return isDOMElement(dom) ? dom : null;
      }, view.dom);
    }, [view, pos]),
  };
}
