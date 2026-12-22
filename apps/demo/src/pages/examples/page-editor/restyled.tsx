import type { CSSProperties } from "react";
import { pageSetup, PageEditor } from "@/components/page-editor";

const setup = pageSetup();

// Variables set on an element apply inside it only; the rest of the app keeps the defaults: the
// editor's type tokens, and shadcn's --primary and --radius for the accent and the corners.
const look = {
  "--editor-font": "ui-serif, Georgia, serif",
  "--editor-font-size": "1.0625rem",
  "--editor-line-height": "1.7",
  "--primary": "#c2410c",
  "--radius": "1rem",
} as CSSProperties;

export function PageEditorRestyled() {
  return (
    <div style={look} className="w-full max-w-xl">
      <PageEditor
        setup={setup}
        className="pl-10 max-sm:pl-0"
        aria-label="Essay"
        defaultContent="<h1>On margins</h1><p>The same editor in a serif, with a warmer accent and rounder menus. Type <code>/</code> to see them.</p><blockquote><p>Every variable falls back to its default.</p></blockquote>"
      />
    </div>
  );
}
