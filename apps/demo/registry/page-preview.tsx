"use client";

import { type Content, type Extension, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { editorText } from "@/components/editor-text";

const basic = union(basicSetup(), editorText);

/** Takes the preview out of focus and the pointer's reach: the `inert` property, which React 18 doesn't set as a prop. */
const inert = (el: HTMLElement | null) => {
  if (el) el.inert = true;
};

export interface PagePreviewProps extends Omit<ComponentProps<"div">, "content"> {
  /** The page's content, as `Editor.Root` takes it: HTML, ProseMirror JSON or a node. A new value redraws it. */
  content: Content;
  /** The page's extensions, so its blocks draw as they do on the page. Default `basicSetup()` with the text's classes. */
  extension?: Extension | undefined;
  /** The page's name, for assistive technology; the preview itself is a picture of it. */
  label: string;
}

/**
 * A linked page, drawn small: a read-only editor of its content at 40% scale, fading out at the
 * bottom. For a hover card on a page mention or link: `<LinkPreview>{(t) => <PagePreview … />}</LinkPreview>`.
 */
export function PagePreview({ content, extension = basic, label, className, ...props }: PagePreviewProps) {
  // Content is read when an editor mounts, so new content mounts a new one.
  const key = typeof content === "string" ? content : JSON.stringify(content);
  return (
    <div
      role="img"
      aria-label={label}
      data-slot="page-preview"
      className={cn("relative h-(--page-preview-height,10rem) w-(--page-preview-width,16rem) overflow-hidden", className)}
      {...props}
    >
      <div ref={inert} data-slot="page-preview-page" className="pointer-events-none w-[250%] origin-top-left scale-[0.4] select-none">
        <Editor.Root key={key} extension={extension} defaultContent={content} mode="view">
          <Editor.Content aria-hidden />
        </Editor.Root>
      </div>
      <div
        aria-hidden
        data-slot="page-preview-fade"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-linear-to-b from-transparent to-popover"
      />
    </div>
  );
}
