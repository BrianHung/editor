import { isDOMElement } from "@editor-components/core/internal";
import { useCodeBlock } from "@editor-components/code-block/react";
import { mermaid } from "@editor-components/mermaid";
import { useEditorView } from "@editor-components/react";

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
