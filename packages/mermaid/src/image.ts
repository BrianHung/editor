import { isDOMElement, ViewPlugin } from "@editor-components/core";
import { Plugin, type PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
export function diagramSize(svg: SVGSVGElement): { width: number; height: number } {
  const box = svg.viewBox?.baseVal;
  if (box?.width && box.height) return { width: box.width, height: box.height };
  const rect = svg.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/** Whether `node` is an `<svg>`, from any window. */
const isSVG = (node: Node): node is SVGSVGElement => isDOMElement(node) && node.nodeName.toLowerCase() === "svg";

/** Options for `diagramImage` and `mermaid.download`. */
export interface DiagramImageOptions {
  /** `"image/svg+xml"` (the default), `"image/png"` or `"image/jpeg"`. */
  type?: string | undefined;
  /** Pixels per unit of a PNG or JPEG. Default 2. */
  scale?: number | undefined;
  /** What a PNG or JPEG is drawn on; a JPEG needs one. Default none for PNG, white for JPEG. */
  background?: string | undefined;
}

/**
 * A drawn diagram as an image file: its SVG, or a PNG or JPEG drawn from it. Where the browser won't
 * draw the SVG to a canvas, it gives the SVG.
 */
export async function diagramImage(svg: SVGSVGElement, { type = "image/svg+xml", scale = 2, background }: DiagramImageOptions = {}): Promise<Blob> {
  const { width, height } = diagramSize(svg);
  const { ownerDocument } = svg;
  // The diagram's window's serializer, the page's being another in an iframe.
  const serializer = new (ownerDocument.defaultView ?? globalThis).XMLSerializer();
  const copy = svg.cloneNode(true);
  if (!isSVG(copy)) return new Blob([serializer.serializeToString(svg)], { type: "image/svg+xml" });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.style.removeProperty("max-width");
  const text = serializer.serializeToString(copy);
  const file = new Blob([text], { type: "image/svg+xml" });
  if (type === "image/svg+xml") return file;
  try {
    const image = ownerDocument.createElement("img");
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    await image.decode();
    const canvas = ownerDocument.createElement("canvas");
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
    // A diagram the browser can't decode or draw (a foreign font, a tainted canvas) is given as its SVG.
    return file;
  }
}

const EXTENSIONS: Record<string, string> = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg" };

/**
 * The file of an editor's last download: the browser reads it after the click, so its object URL
 * lives until the editor's next download, or the editor goes.
 */
class Downloads implements PluginView {
  private url: string | null = null;

  keep(url: string) {
    this.destroy();
    this.url = url;
  }

  destroy() {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}

const downloads = ViewPlugin.define("diagramDownloads", () => new Downloads());

/** The plugin `mermaid()` adds, which owns each editor's downloaded file. */
export const downloadsPlugin = new Plugin({ view: downloads.view });

export async function downloadDiagram(
  view: EditorView,
  svg: SVGSVGElement,
  { name = "diagram", ...options }: DiagramImageOptions & { name?: string | undefined } = {},
): Promise<void> {
  const blob = await diagramImage(svg, options);
  const url = URL.createObjectURL(blob);
  const link = svg.ownerDocument.createElement("a");
  link.href = url;
  link.download = `${name}.${EXTENSIONS[blob.type] ?? "svg"}`;
  link.click();
  // An editor without `mermaid()`, or one destroyed while the image was drawn, keeps nothing: the
  // click has taken the file.
  const owner = downloads.get(view);
  if (owner) owner.keep(url);
  else URL.revokeObjectURL(url);
}
