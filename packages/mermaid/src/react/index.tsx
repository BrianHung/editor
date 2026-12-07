import { useCodeBlock } from "@editor-components/code-block/react";
import { useEditorView } from "@editor-components/react";
import { codePreviewOf, type MermaidResult, type RenderMermaidOptions, renderMermaid } from "@editor-components/mermaid";
import { useEffect, useRef, useState } from "react";

/** Props for `MermaidPreview`. */
export interface MermaidPreviewProps extends RenderMermaidOptions {
  /** How long typing pauses before the diagram redraws, in ms. Default 300. */
  delay?: number;
  /** The diagram's accessible name. Default "Diagram". */
  label?: string;
}

/** Mermaid's dark theme under light text, its default under dark text. */
function themeFor(element: Element | null): string {
  if (!element) return "default";
  const [r = 0, g = 0, b = 0] = (getComputedStyle(element).color.match(/[\d.]+/g) ?? []).map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "dark" : "default";
}

/**
 * The diagram of a Mermaid code block, under its code: for `defineCodeBlockViews({ Preview })`.
 * Draws nothing for other languages, or while the block shows only its code. Mermaid loads the first
 * time a diagram draws, and the diagram redraws once typing pauses; while it can't be drawn, the
 * error shows in its place.
 *
 * Unstyled: `[data-mermaid]` holds `[data-mermaid-diagram]` (the SVG) or `[data-mermaid-error]`, and
 * `data-mode` is `"preview"` or `"split"`.
 */
export function MermaidPreview({ load, theme, delay = 300, label = "Diagram" }: MermaidPreviewProps) {
  const { node } = useCodeBlock();
  const mode = codePreviewOf(node);
  const code = node.textContent;
  const ref = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<MermaidResult | null>(null);
  const drawn = useRef(false);
  const shown = mode === "preview" || mode === "split";

  useEffect(() => {
    if (!shown) return;
    let live = true;
    // The first drawing at once, the next after typing pauses.
    const timer = setTimeout(
      () => {
        renderMermaid(code, { load, theme: theme ?? themeFor(ref.current) }).then((next) => {
          drawn.current = true;
          if (live) setResult(next);
        });
      },
      drawn.current ? delay : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [code, shown, load, theme, delay]);

  if (!shown) return null;
  return (
    <div ref={ref} data-mermaid="" data-mode={mode} aria-busy={result === null || undefined}>
      {result?.svg !== undefined ? (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Mermaid's own SVG, drawn at its strict security level.
        <div data-mermaid-diagram="" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: result.svg }} />
      ) : result?.error !== undefined ? (
        <p data-mermaid-error="">{result.error}</p>
      ) : null}
    </div>
  );
}

/** The diagram of the code block a header is in, for Expand and Download. */
export interface UseMermaidDiagram {
  /** The block draws a diagram: it is in Mermaid and shows its preview. */
  shown: boolean;
  /** The diagram as drawn now, or null while it is drawing or can't be drawn. */
  diagram: () => SVGSVGElement | null;
}

/** For a code block's header: whether it draws a diagram, and the diagram `MermaidPreview` drew. */
export function useMermaidDiagram(): UseMermaidDiagram {
  const { node, getPos } = useCodeBlock();
  const view = useEditorView();
  const mode = codePreviewOf(node);
  return {
    shown: mode === "preview" || mode === "split",
    diagram: () => {
      const dom = view?.nodeDOM(getPos());
      return dom instanceof Element ? dom.querySelector<SVGSVGElement>("[data-mermaid-diagram] > svg") : null;
    },
  };
}
