import { type MathExit, math } from "@editor-components/math";
import { type CloseOptions, useEditorView, usePopup } from "@editor-components/react";
import { useCallback } from "react";
import { renderMath, useKatex } from "./render";

/**
 * The open equation as `MathEditor`'s parts read it: `usePopup(math.editor)`, with KaTeX's message
 * when the source doesn't parse (null until KaTeX loads), and `close` taking where the cursor goes.
 */
export function useOpenEquation() {
  const view = useEditorView();
  const popup = usePopup(math.editor);
  const latex = popup.target?.latex ?? "";
  const block = !!popup.target?.block;
  const ready = useKatex();
  const error = ready && latex.trim() ? (renderMath(latex, block)?.error ?? null) : null;
  const close = useCallback(
    ({ exit, focus = true }: CloseOptions & { exit?: MathExit | undefined } = {}) => {
      if (!view || !(exit ? math.closeTo(exit) : math.close)(view.state, view.dispatch)) return;
      if (focus) view.focus();
    },
    [view],
  );
  const setLatex = useCallback((next: string) => void (view && math.setLatex(next)(view.state, view.dispatch)), [view]);
  return { latex, block, error, setLatex, close };
}
