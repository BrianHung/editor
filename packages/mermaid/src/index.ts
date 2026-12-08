import { defineNodeAttr } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { Command } from "prosemirror-state";

/** How a diagram's code block shows: its code, the diagram, or both, the diagram under the code. */
export type CodePreview = "code" | "preview" | "split";

const MODES: readonly CodePreview[] = ["code", "preview", "split"];

const isMode = (value: unknown): value is CodePreview => MODES.some((mode) => mode === value);

/** Whether `node` is a code block in Mermaid. */
const isMermaid = (node: Node | null | undefined): node is Node => !!node?.type.spec.code && node.attrs.language === "mermaid";

/** How a code block shows, or null when it draws no diagram (it isn't in Mermaid). */
export function codePreviewOf(node: Node | null | undefined): CodePreview | null {
  if (!isMermaid(node)) return null;
  return isMode(node.attrs.preview) ? node.attrs.preview : "split";
}

/** Show the code, the diagram or both for the Mermaid code block at `pos`, or the one the cursor is in. */
export const setCodePreview =
  (mode: CodePreview, pos?: number): Command =>
  (state, dispatch) => {
    const { $from } = state.selection;
    const at = pos ?? ($from.parent.type.spec.code ? $from.before() : -1);
    if (at < 0 || !isMermaid(state.doc.nodeAt(at))) return false;
    dispatch?.(state.tr.setNodeAttribute(at, "preview", mode));
    return true;
  };

/**
 * Code blocks in Mermaid draw their diagram: `attrs.preview` says whether the block shows its code,
 * the diagram or both (`"split"`, what `null` means), kept in the document as `data-preview`. Draw
 * the diagram with `MermaidPreview` from `@editor-components/mermaid/react`, passed to
 * `defineCodeBlockViews({ Preview })`.
 */
export function defineMermaid() {
  return defineNodeAttr({
    type: "code_block",
    attr: "preview",
    default: null,
    validate: "string|null",
    toDOM: (value) => (isMode(value) && value !== "split" ? { "data-preview": value } : null),
    parseDOM: (dom) => {
      const mode = dom.getAttribute("data-preview");
      return isMode(mode) && mode !== "split" ? mode : null;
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
export function renderMermaid(code: string, { load = () => import("mermaid"), theme = "default" }: RenderMermaidOptions = {}): Promise<MermaidResult> {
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

/** How far a diagram zooms when expanded: from half to four times the size that fits, a half at a time. */
export const DIAGRAM_ZOOM = { min: 0.5, max: 4, step: 0.5 } as const;

/** The zoom one step in (`1`) or out (`-1`) from `zoom`, within `DIAGRAM_ZOOM`. */
export function zoomDiagram(zoom: number, dir: -1 | 1): number {
  const { min, max, step } = DIAGRAM_ZOOM;
  return Math.min(max, Math.max(min, Math.round((zoom + dir * step) / step) * step));
}

/** A diagram's size in its own units, from its `viewBox`, or as drawn when it has none. */
export function diagramSize(svg: SVGSVGElement): { width: number; height: number } {
  const box = svg.viewBox?.baseVal;
  if (box?.width && box.height) return { width: box.width, height: box.height };
  const rect = svg.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/** Options for `diagramImage` and `downloadDiagram`. */
export interface DiagramImageOptions {
  /** `"image/svg+xml"` (the default), `"image/png"` or `"image/jpeg"`. */
  type?: string;
  /** Pixels per unit of a PNG or JPEG. Default 2. */
  scale?: number;
  /** What a PNG or JPEG is drawn on; a JPEG needs one. Default none for PNG, white for JPEG. */
  background?: string;
}

/**
 * A drawn diagram as an image file: its SVG, or a PNG or JPEG drawn from it. Where the browser won't
 * draw the SVG to a canvas, it gives the SVG.
 */
export async function diagramImage(svg: SVGSVGElement, { type = "image/svg+xml", scale = 2, background }: DiagramImageOptions = {}): Promise<Blob> {
  const { width, height } = diagramSize(svg);
  const copy = svg.cloneNode(true);
  if (!(copy instanceof SVGSVGElement)) return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.style.maxWidth = "";
  const text = new XMLSerializer().serializeToString(copy);
  const file = new Blob([text], { type: "image/svg+xml" });
  if (type === "image/svg+xml") return file;
  try {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    const fill = background ?? (type === "image/jpeg" ? "#fff" : undefined);
    if (fill) {
      context.fillStyle = fill;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    return blob ?? file;
  } catch {
    return file;
  }
}

const EXTENSIONS: Record<string, string> = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg" };

/** Save a drawn diagram as `name` (default `"diagram"`), as an SVG, PNG or JPEG (`diagramImage`). */
export async function downloadDiagram(svg: SVGSVGElement, { name = "diagram", ...options }: DiagramImageOptions & { name?: string } = {}): Promise<void> {
  const blob = await diagramImage(svg, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.${EXTENSIONS[blob.type] ?? "svg"}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
