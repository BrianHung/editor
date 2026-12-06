import { pageAttrs, setPageAttrs } from "@editor-components/page";
import { useEditorState, useEditorView } from "@editor-components/react";
import { createPortal } from "react-dom";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuCheckboxItem, EditorMenuContent, EditorMenuGroup, EditorMenuLabel, EditorMenuTrigger } from "@/components/ui/editor-menu";

/**
 * Notion's ⋯ at the top bar's end, with the page's "Full width" switch under Appearance, as Notion's
 * page menu has it. It sits in the editor (for its state) and draws its button into `container`.
 */
export function NotionPageMenu({ container }: { container: HTMLElement | null }) {
  const view = useEditorView();
  const fullWidth = useEditorState((state) => pageAttrs(state).fullWidth);
  if (!container) return null;
  return createPortal(
    <EditorMenu>
      <EditorMenuTrigger
        aria-label="Page settings"
        className="flex size-7 items-center justify-center rounded-[6px] outline-none hover:bg-[rgb(33_27_23/0.05)] dark:hover:bg-white/5"
      >
        <SFEllipsis size={16} />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-[265px]">
        <EditorMenuGroup>
          <EditorMenuLabel>Appearance</EditorMenuLabel>
          <EditorMenuCheckboxItem
            indicator="switch"
            icon={<EditorIcons.fullWidth className="size-4" />}
            checked={fullWidth}
            onCheckedChange={(on) => {
              if (view) setPageAttrs({ fullWidth: on })(view.state, view.dispatch);
            }}
          >
            Full width
          </EditorMenuCheckboxItem>
        </EditorMenuGroup>
      </EditorMenuContent>
    </EditorMenu>,
    container,
  );
}
