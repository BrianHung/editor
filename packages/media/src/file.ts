import { defineNodes, Priority, union, withPriority } from "@editor-components/core";
import type { DOMOutputSpec, NodeSpec } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { defineMediaBlock, type MediaFileOptions } from "./blocks";
import { insertMedia, setMediaAttrs } from "./commands";
import { uploadAttrs } from "./schema";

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
  /** The id of the upload filling it in, while one is under way. */
  upload: string | null;
}

/** `data:` types a browser runs as a page or a script, which a download link never takes. */
const ACTIVE = /^data:(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml|[\w.+-]+\/(?:x-)?(?:java|ecma)script)[;,]/i;

/**
 * Whether a file block may link to `src`: `http(s)`, `blob:`, or a `data:` URL of a type that
 * doesn't run as a page (no HTML, SVG, XML or script). Anything else, such as `javascript:`, is dropped.
 */
export const isSafeFileSrc = (src: string): boolean => {
  const url = src.trim();
  return /^(?:https?:|blob:)/i.test(url) || (/^data:/i.test(url) && !ACTIVE.test(url));
};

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

const byteSize = (value: string | null) => {
  const n = value === null ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/**
 * A file on its own line: an atom with `src`, `name`, `size` and `mimeType`. In HTML it is
 * `<div data-file><a href download>name</a></div>`, with `data-size` and `data-mime-type` on the
 * `div`. `src` is empty while the block waits for a file.
 */
export const fileNode: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: {
    src: { default: "", validate: "string" },
    name: { default: "", validate: "string" },
    size: { default: null, validate: "number|null" },
    mimeType: { default: null, validate: "string|null" },
    ...uploadAttrs,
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
          size: byteSize(dom.getAttribute("data-size")),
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
    return ["div", attrs, ["a", { ...(isSafeFileSrc(src) ? { href: src } : {}), download: name }, name || src]];
  },
  leafText: (node) => node.attrs.name as string,
};

/** A file's attributes, from the file itself: its name, size and type. */
export const fileAttrsOf = (file: File): Pick<FileAttrs, "name" | "size" | "mimeType"> => ({ name: file.name, size: file.size, mimeType: file.type || null });

/** A link a file block takes: any `http(s)` address, named by its last path part. */
const linkAttrs = (url: string): Partial<FileAttrs> | null =>
  /^https?:/i.test(url.trim()) ? { src: url.trim(), name: fileNameOf(url), size: null, mimeType: null } : null;

/**
 * File attachments: `file`, a file on its own line with its name and size. Pasting or dropping a
 * file no other media block takes (an image stays an image) puts a file block in at once, which
 * shows the upload's progress and, if it fails, Retry. Files go through `upload`, else the app's
 * `defineMediaUpload`, else become `data:` URLs. A link given to its picker becomes the file's address.
 *
 * The node renders as a plain `<div data-file>` with a link. For the icon, the size, the upload's
 * progress and the picker's button, add `defineFileViews()` from `@editor-components/media/react`.
 */
export function defineFile({ upload, accept = () => true }: MediaFileOptions = {}) {
  return union(
    defineNodes({ file: fileNode }),
    // After the other media blocks, so a file goes to the one made for it first.
    withPriority(defineMediaBlock({ name: "file", upload, accept, fileAttrs: fileAttrsOf, link: linkAttrs }), Priority.lowest),
  );
}

/**
 * A file block, selected, in place of an empty line or after the block the selection ends in. With
 * no `src` it waits for one, its picker open: the `/` menu's "File".
 */
export const insertFile = (attrs: Partial<FileAttrs> = {}): Command => insertMedia("file", attrs);

/** Change some of a file block's attributes, the selected one's by default: `{ name }` renames it. */
export const setFileAttrs = (attrs: Partial<FileAttrs>, pos?: number): Command => setMediaAttrs(attrs, pos, "file");
