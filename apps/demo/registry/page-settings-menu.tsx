"use client";

import { Menu } from "@base-ui/react/menu";
import { pageFonts, type PageFont } from "@editor-components/page";
import { usePageAttrs } from "@editor-components/page/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
import { cn } from "@/lib/utils";

const FONT_LABELS: Record<PageFont, string> = { default: "Default", serif: "Serif", mono: "Mono" };
const FONT_FAMILIES: Record<PageFont, string> = {
  default: "var(--editor-font)",
  serif: "var(--editor-page-font-serif)",
  mono: "var(--editor-page-font-mono, var(--editor-font-mono))",
};

/**
 * A page menu's appearance settings: the typeface (Default, Serif, Mono, each shown in its face),
 * Small text and Full width. Put them in an `EditorMenuContent`; they read and set the page's
 * settings in the editor around it.
 */
export function PageAppearanceItems() {
  const page = usePageAttrs();
  return (
    <>
      <EditorMenuGroup>
        <EditorMenuLabel>Style</EditorMenuLabel>
        <EditorMenuRadioGroup value={page.font} onValueChange={(font: PageFont) => page.set({ font })} className="grid grid-cols-3 gap-1 px-1 pb-1">
          {pageFonts.map((font) => (
            <Menu.RadioItem
              key={font}
              value={font}
              closeOnClick={false}
              className="flex h-16 cursor-default flex-col items-center justify-center rounded-editor-menu-item text-editor-menu-muted outline-none data-checked:text-editor-accent data-highlighted:bg-editor-menu-highlight"
            >
              <span aria-hidden className="text-[22px] leading-none" style={{ fontFamily: FONT_FAMILIES[font] }}>
                Ag
              </span>
              <span className="mt-1 text-[12px]">{FONT_LABELS[font]}</span>
            </Menu.RadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuGroup>
      <EditorMenuGroup>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.text className="size-4" />}
          checked={page.smallText}
          onCheckedChange={(smallText) => page.set({ smallText })}
        >
          Small text
        </EditorMenuCheckboxItem>
        <EditorMenuCheckboxItem
          indicator="switch"
          icon={<EditorIcons.fullWidth className="size-4" />}
          checked={page.fullWidth}
          onCheckedChange={(fullWidth) => page.set({ fullWidth })}
        >
          Full width
        </EditorMenuCheckboxItem>
      </EditorMenuGroup>
    </>
  );
}

/** A ⋯ button with the page's appearance settings in a menu. Put it inside `Editor.Root`. */
export function PageSettingsMenu({ className }: { className?: string | undefined }) {
  return (
    <EditorMenu>
      <EditorMenuTrigger
        aria-label="Page settings"
        className={cn(
          "flex size-7 items-center justify-center rounded-[6px] text-editor-muted outline-none hover:bg-editor-menu-hover focus-visible:editor-focus-ring",
          className,
        )}
      >
        <EditorIcons.more aria-hidden className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-[265px]">
        <PageAppearanceItems />
      </EditorMenuContent>
    </EditorMenu>
  );
}
