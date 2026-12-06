import { defineNodeAttr } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { Command } from "prosemirror-state";

/** How a diagram's code block shows: its code, the diagram, or both, the diagram under the code. */
export type CodePreview = "code" | "preview" | "split";

const MODES: readonly CodePreview[] = ["code", "preview", "split"];

/** The code block's language that draws a diagram. */
export const MERMAID = "mermaid";

/** Whether `node` is a code block in Mermaid. */
export const isMermaid = (node: Node | null | undefined): boolean => !!node?.type.spec.code && node.attrs.language === MERMAID;

/** How the code block at `pos` shows, or null when it draws no diagram. */
export function codePreviewOf(node: Node | null | undefined): CodePreview | null {
  if (!isMermaid(node)) return null;
  const mode = node!.attrs.preview as string;
  return (MODES as readonly string[]).includes(mode) ? (mode as CodePreview) : "split";
}

/** Show the code, the diagram or both for the code block at `pos`. */
export const setCodePreview =
  (mode: CodePreview, pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!isMermaid(node)) return false;
    dispatch?.(state.tr.setNodeAttribute(pos, "preview", mode));
    return true;
  };

/**
 * Code blocks in Mermaid draw their diagram: `attrs.preview` says whether the block shows its code,
 * the diagram or both (`"split"`, the default), kept in the document as `data-preview`. Draw the
 * diagram with `MermaidPreview` from `@editor-components/mermaid/react`, passed to
 * `defineCodeBlockView({ Preview })`.
 */
export function defineMermaid() {
  return defineNodeAttr({
    type: "code_block",
    attr: "preview",
    default: "split",
    validate: "string",
    toDOM: (value) => (value === "split" ? null : { "data-preview": String(value) }),
    parseDOM: (dom) => {
      const mode = dom.getAttribute("data-preview");
      return mode && (MODES as readonly string[]).includes(mode) ? mode : "split";
    },
  });
}

/** What `renderMermaid` gives: the diagram's SVG, or why it couldn't be drawn. */
export type MermaidResult = { svg: string; error?: undefined } | { svg?: undefined; error: string };

/** Options for `renderMermaid`. */
export interface RenderMermaidOptions {
  /** Loads Mermaid, so it is fetched only when a diagram first draws. Default `() => import("mermaid")`. */
  load?: () => Promise<{ default: MermaidApi }>;
  /** Mermaid's theme: `"default"`, `"dark"`, `"neutral"`. Default `"default"`. */
  theme?: string;
}

/** The part of Mermaid's API this package uses. */
export interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg: string }>;
}

let count = 0;
// One render at a time: Mermaid's configuration is global, and each render sets the theme.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Draw Mermaid `code` as SVG, loading Mermaid the first time. Mermaid runs at its `strict` security
 * level, so a diagram's labels can't hold script or links that run it.
 */
export function renderMermaid(
  code: string,
  { load = () => import("mermaid") as Promise<{ default: MermaidApi }>, theme = "default" }: RenderMermaidOptions = {},
): Promise<MermaidResult> {
  const run = async (): Promise<MermaidResult> => {
    if (!code.trim()) return { error: "Empty diagram" };
    try {
      const { default: mermaid } = await load();
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme });
      const { svg } = await mermaid.render(`editor-mermaid-${++count}`, code);
      return { svg };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    } finally {
      // Mermaid leaves the element it measured in when a diagram fails.
      document.getElementById(`deditor-mermaid-${count}`)?.remove();
    }
  };
  const result = queue.then(run, run);
  queue = result;
  return result;
}
