import { useCodeBlock } from "@editor-components/code-block/react";
import { type MermaidResult, type RenderMermaidOptions, renderMermaid, mermaid } from "@editor-components/mermaid";
import { useNodeParts, usePhrase, useEditorView } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";
import { isDOMElement } from "@editor-components/core";

/** Props for `MermaidPreview`. */
export interface MermaidPreviewProps extends RenderMermaidOptions {
  /** How long typing pauses before the diagram redraws, in ms. Default 300. */
  delay?: number | undefined;
  /** The diagram's accessible name. Default "Diagram". */
  "aria-label"?: string | undefined;
}

/** Mermaid's dark theme under light text, its default under dark text. */
function themeFor(element: Element | null): string {
  if (!element) return "default";
  const color = element.ownerDocument.defaultView?.getComputedStyle(element).color ?? "";
  const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "dark" : "default";
}

/**
 * The diagram of a Mermaid code block, for `codeBlock({ preview })`, redrawn once typing
 * pauses and showing its error while it can't be drawn.
 */
export function MermaidPreview({ load, theme, delay = 300, "aria-label": label }: MermaidPreviewProps) {
  const { node } = useCodeBlock();
  const part = useNodeParts(node);
  const say = usePhrase();
  const mode = mermaid.codePreviewOf(node);
  const code = node.textContent;
  const ref = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<MermaidResult | null>(null);
  const drawn = useRef(false);
  const shown = mode === "preview" || mode === "split";

  useEffect(() => {
    if (!shown) return;
    // A render still waiting its turn when the code changes or the block goes never runs.
    const controller = new AbortController();
    // The first drawing at once, the next after typing pauses.
    const timer = setTimeout(
      () => {
        renderMermaid(code, { load, theme: theme ?? themeFor(ref.current), signal: controller.signal }).then(
          (next) => {
            drawn.current = true;
            if (!controller.signal.aborted) setResult(next);
          },
          // Only an abort rejects (a diagram's own error is in its result): a newer drawing replaced it.
          () => {},
        );
      },
      drawn.current ? delay : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [code, shown, load, theme, delay]);

  if (!shown) return null;
  return (
    <div ref={ref} {...part("mermaid")} data-mode={mode} aria-busy={result === null || undefined}>
      {result?.svg !== undefined ? (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Mermaid's own SVG, drawn at its strict security level.
        <div {...part("mermaid-diagram")} role="img" aria-label={label ?? say("Diagram")} dangerouslySetInnerHTML={{ __html: result.svg }} />
      ) : result?.error !== undefined ? (
        <p {...part("mermaid-error", { whiteSpace: "pre-wrap" })}>{say(result.error)}</p>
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
  const mode = mermaid.codePreviewOf(node);
  return {
    shown: mode === "preview" || mode === "split",
    diagram: () => {
      const dom = view?.nodeDOM(getPos());
      return isDOMElement(dom) ? dom.querySelector<SVGSVGElement>("[data-slot=mermaid-diagram] > svg") : null;
    },
  };
}
