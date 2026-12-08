import { createPortal } from "react-dom";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { EditorMenu, EditorMenuContent, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { PageAppearanceItems } from "@/components/ui/page-header";

/**
 * Notion's ⋯ at the top bar's end, with the page's typeface, Small text and Full width at its top,
 * as Notion's page menu has them. It sits in the editor (for its state) and draws its button into
 * `container`.
 */
export function NotionPageMenu({ container }: { container: HTMLElement | null }) {
  if (!container) return null;
  return createPortal(
    <EditorMenu>
      <EditorMenuTrigger
        aria-label="Page settings"
        className="flex size-7 items-center justify-center rounded-[6px] outline-none hover:bg-[rgb(33_27_23/0.05)] focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
      >
        <SFEllipsis size={16} />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-[265px]">
        <PageAppearanceItems />
      </EditorMenuContent>
    </EditorMenu>,
    container,
  );
}
