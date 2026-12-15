import type { CSSProperties } from "react";
import { definePage, PageEditor } from "@/components/page-editor";

const extension = definePage();

// Tokens set on an element apply inside it only; the rest of the app keeps the defaults.
const look = {
  "--editor-font": "ui-serif, Georgia, serif",
  "--editor-font-size": "1.0625rem",
  "--editor-line-height": "1.7",
  "--editor-accent": "#c2410c",
  "--editor-h1-size": "2.25em",
  "--editor-menu-radius": "14px",
  "--editor-radius": "10px",
} as CSSProperties;

export function PageEditorRestyled() {
  return (
    <div style={look} className="w-full max-w-xl">
      <PageEditor
        extension={extension}
        className="pl-10 max-sm:pl-0"
        aria-label="Essay"
        defaultContent="<h1>On margins</h1><p>The same editor in a serif, with a warmer accent and rounder menus. Type <code>/</code> to see them.</p><blockquote><p>Every token falls back to its default.</p></blockquote>"
      />
    </div>
  );
}
