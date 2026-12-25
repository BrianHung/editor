import { attrsReader, nodeSpecs, Prec, type Extension } from "@editor-components/core";
import type { AttributeSpec, DOMOutputSpec, Node, NodeSpec } from "prosemirror-model";
import { isSafeMediaSrc, mediaBlock, safeSrc } from "./blocks";
import { parseUpload, uploadAttrs, uploadDOMAttrs, type MediaFileOptions } from "./schema";
import { blockType } from "@editor-components/extensions/block-types";
import { insertMedia } from "./commands";
import { leafContainer, markdownRule, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";

const fileAttrSpecs = {
  src: { default: "", validate: "string" },
  name: { default: "", validate: "string" },
  size: { default: null, validate: "number|null" },
  mimeType: { default: null, validate: "string|null" },
  ...uploadAttrs,
} as const satisfies Record<string, AttributeSpec>;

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

/** The name a link gives a file: the last part of its path, decoded, or the host. */
export function fileNameOf(url: string): string {
  const text = url.trim();
  if (!URL.canParse(text)) return text;
  const { pathname, hostname } = new URL(text);
  const last = pathname.split("/").filter(Boolean).pop();
  if (!last) return hostname;
  try {
    return decodeURIComponent(last);
  } catch {
    // A malformed escape (`%E0%A4`) can't be decoded: the name as the link writes it.
    return last;
  }
}

const byteSize = (value: string | null) => {
  const n = value === null ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** A file block's attributes, typed. */
export const fileAttrsOf: (node: Node) => FileAttrs = attrsReader(fileAttrSpecs);

/**
 * A file on its own line: an atom with `src`, `name`, `size` and `mimeType`. In HTML it is
 * `<div data-node="file"><a href download>name</a></div>`, with `data-size` and `data-mime-type` on the
 * `div`. `src` is empty while the block waits for a file.
 */
export const fileNode: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: fileAttrSpecs,
  parseDOM: [
    {
      tag: "div[data-node=file]",
      getAttrs: (dom) => {
        // Without an address while it uploads, its link still has its name.
        const link = dom.querySelector("a");
        const href = link?.getAttribute("href") ?? "";
        const src = isSafeMediaSrc(href) ? href.trim() : "";
        return {
          src,
          // An untitled file is drawn with its address, but has no name: its `download` says so.
          name: link?.getAttribute("download") ?? (link?.textContent?.trim() || (src ? fileNameOf(src) : "")),
          size: byteSize(dom.getAttribute("data-size")),
          mimeType: dom.getAttribute("data-mime-type"),
          ...parseUpload(dom),
        };
      },
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { src, name, size, mimeType } = fileAttrsOf(node);
    const attrs: Record<string, string> = { "data-node": "file", ...uploadDOMAttrs(node) };
    if (size !== null) attrs["data-size"] = String(size);
    if (mimeType) attrs["data-mime-type"] = mimeType;
    return ["div", attrs, ["a", { "data-slot": "file-link", ...(isSafeMediaSrc(src) ? { href: src } : {}), download: name }, name || src]];
  },
  leafText: (node) => fileAttrsOf(node).name,
};

/** A file's attributes, from the file itself: its name, size and type. */
export const fileAttrsFrom = (file: File): Pick<FileAttrs, "name" | "size" | "mimeType"> => ({ name: file.name, size: file.size, mimeType: file.type || null });

/** A link a file block takes: any `http(s)` address, named by its last path part. */
const linkAttrs = (url: string): Partial<FileAttrs> | null =>
  /^https?:/i.test(url.trim()) ? { src: url.trim(), name: fileNameOf(url), size: null, mimeType: null } : null;

/** File attachments: `file`, a file on its own line with its name and size, for files no other media block takes. */
export function file({ upload, accept = () => true }: MediaFileOptions = {}): Extension {
  return [
    nodeSpecs.of({ file: fileNode }),
    // After the other media blocks, so a file goes to the one made for it first.
    Prec.lowest(mediaBlock({ name: "file", parts: ["file-link"], upload, accept, fileAttrs: fileAttrsFrom, link: linkAttrs })),
    blockType.of({
      id: "file",
      title: "File",
      description: "Upload or embed with a link.",
      group: "media",
      keywords: ["attachment", "upload", "pdf", "document", "download"],
      icon: "file",
      node: "file",
      insert: insertMedia("file"),
    }),
    file.markdown,
  ];
}

/** Files as an empty `:::file` container with their address, name, size and type. */
file.markdown = markdownRule.of({
  containers: { file: true },
  nodes: {
    file: (state, node) => {
      const { src, name, size, mimeType } = fileAttrsOf(node);
      writeContainer(state, node, "file", { src, name, size, mimeType });
    },
  },
  tokens: {
    container_file: {
      node: "file",
      getAttrs: (token) => {
        const { src, name, size, mimeType } = tokenAttrs(token);
        return { src: safeSrc(src), name: name ?? "", size: size && Number.isFinite(Number(size)) ? Number(size) : null, mimeType: mimeType ?? null };
      },
    },
  },
  plugins: [leafContainer("file", { caption: false })],
});
