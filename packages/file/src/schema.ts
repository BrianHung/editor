import type { DOMOutputSpec, NodeSpec } from "prosemirror-model";

/** A file block's attributes, as they are in its JSON. */
export interface FileAttrs {
  /** Where the file is; empty for a block waiting for one. */
  src: string;
  /** Its name, as it shows and as it downloads: `"report.pdf"`. */
  name: string;
  /** Its size in bytes, or `null` when it isn't known (a linked file). */
  size: number | null;
  /** Its type, `"application/pdf"`, or `null` when it isn't known. */
  mimeType: string | null;
}

/** An address a file may come from: `http(s)`, `blob:` or a `data:` URL. Anything else (`javascript:`) is dropped. */
export const isSafeFileSrc = (src: string): boolean => /^(?:https?:|blob:|data:)/i.test(src.trim());

/** The name a link gives a file: the last part of its path, decoded, or the host. */
export function fileNameOf(url: string): string {
  try {
    const { pathname, hostname } = new URL(url.trim());
    const last = pathname.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : hostname;
  } catch {
    return url.trim();
  }
}

/**
 * A size in bytes as people read it: `8 B`, `24.5 KB`, `3 MB`. Powers of 1024, one decimal under
 * ten units and none above.
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const shown = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${shown} ${units[unit]}`;
}

const sizeOf = (value: string | null) => {
  const n = value === null ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/**
 * A file on its own line: an atom with `src`, `name`, `size` and `mimeType`. In HTML it is
 * `<div data-file><a href download>name</a></div>`, with `data-size` and `data-mime-type` on the
 * `div`. `src` is empty while the block waits for a file.
 */
export const fileBlock: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: {
    src: { default: "", validate: "string" },
    name: { default: "", validate: "string" },
    size: { default: null, validate: "number|null" },
    mimeType: { default: null, validate: "string|null" },
  },
  parseDOM: [
    {
      tag: "div[data-file]",
      getAttrs: (dom) => {
        const link = dom.querySelector("a[href]");
        const href = link?.getAttribute("href") ?? "";
        const src = isSafeFileSrc(href) ? href.trim() : "";
        return {
          src,
          name: link?.getAttribute("download") || link?.textContent?.trim() || (src ? fileNameOf(src) : ""),
          size: sizeOf(dom.getAttribute("data-size")),
          mimeType: dom.getAttribute("data-mime-type"),
        };
      },
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { src, name, size, mimeType } = node.attrs as FileAttrs;
    const attrs: Record<string, string> = { "data-file": "" };
    if (size !== null) attrs["data-size"] = String(size);
    if (mimeType) attrs["data-mime-type"] = mimeType;
    const safe = isSafeFileSrc(src);
    return ["div", attrs, ["a", { ...(safe ? { href: src } : {}), download: name }, name || src]];
  },
  leafText: (node) => node.attrs.name as string,
};
