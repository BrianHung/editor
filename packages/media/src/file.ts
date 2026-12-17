import { nodeSpecs, Prec, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { insertMedia } from "./commands";
import { mediaBlock } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { leafContainer, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { safeSrc } from "./markdown";
import { type FileAttrs, fileNameOf, fileAttrsOf, fileNode, fileAttrsFrom } from "./file-schema";

/** A link a file block takes: any `http(s)` address, named by its last path part. */
const linkAttrs = (url: string): Partial<FileAttrs> | null =>
  /^https?:/i.test(url.trim()) ? { src: url.trim(), name: fileNameOf(url), size: null, mimeType: null } : null;

/** File attachments: `file`, a file on its own line with its name and size, for files no other media block takes. */
export function file({ upload, accept = () => true }: MediaFileOptions = {}) {
  return union(
    nodeSpecs.of({ file: fileNode }),
    // After the other media blocks, so a file goes to the one made for it first.
    Prec.lowest(mediaBlock({ name: "file", upload, accept, fileAttrs: fileAttrsFrom, link: linkAttrs })),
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
  );
}

/** Files as an empty `:::file` container with their address, name, size and type. */
file.markdown = markdownRules.of({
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
