import { isDOMElement } from "@editor-components/core/internal";
/** A diagram's size in its own units, from its `viewBox`, or as drawn when it has none. */
export function diagramSize(svg: SVGSVGElement): { width: number; height: number } {
  const box = svg.viewBox?.baseVal;
  if (box?.width && box.height) return { width: box.width, height: box.height };
  const rect = svg.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

/** Whether `node` is an `<svg>`, from any window. */
const isSVG = (node: Node): node is SVGSVGElement => isDOMElement(node) && node.nodeName.toLowerCase() === "svg";

/** Options for `diagramImage` and `downloadDiagram`. */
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
    return file;
  }
}

const EXTENSIONS: Record<string, string> = { "image/svg+xml": "svg", "image/png": "png", "image/jpeg": "jpg" };

/** Save a drawn diagram as `name` (default `"diagram"`), as an SVG, PNG or JPEG (`diagramImage`). */
export async function downloadDiagram(
  svg: SVGSVGElement,
  { name = "diagram", ...options }: DiagramImageOptions & { name?: string | undefined } = {},
): Promise<void> {
  const blob = await diagramImage(svg, options);
  const url = URL.createObjectURL(blob);
  const link = svg.ownerDocument.createElement("a");
  link.href = url;
  link.download = `${name}.${EXTENSIONS[blob.type] ?? "svg"}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
