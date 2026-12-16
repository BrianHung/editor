import { EmojiProvider, type Frequents } from "emoji-components";
import * as React from "react";
import { palette } from "@/components/ui/color-palette";
import { StylePortal } from "@/components/ui/style-portal";
import { cn } from "@/lib/utils";
import { notionPalette } from "@/registry/blocks/notion-page/notion-data";
import type { StyleId } from "./style";

export { lightDark as ld } from "@/components/ui/style-portal";

/** Each style's colors for text and backgrounds: Notion's own, the registry's nine for the rest. */
export const PALETTES: Record<StyleId, typeof palette> = { notion: notionPalette, linear: palette, slack: palette, claude: palette, chatgpt: palette };

export const SCENE_HEIGHT = 640;

/**
 * Each style's frequently used emoji, under a key of its own: one store would let a pick in the
 * Notion scene reorder Slack's `:` list, where each app only knows its own.
 */
export function StyleEmoji({ styleId, children }: { styleId: StyleId; children: React.ReactNode }) {
  const key = `emoji-components:frequents:${styleId}`;
  const [frequents, setFrequents] = React.useState<Frequents>({});
  React.useEffect(() => {
    try {
      setFrequents(JSON.parse(localStorage.getItem(key) ?? "{}"));
    } catch {}
  }, [key]);
  const change = React.useCallback(
    (next: Frequents) => {
      setFrequents(next);
      localStorage.setItem(key, JSON.stringify(next));
    },
    [key],
  );
  return (
    <EmojiProvider frequents={frequents} onFrequentsChange={change}>
      {children}
    </EmojiProvider>
  );
}

/**
 * Whether a scene fills the frame it is shown in, edge to edge: its window drops its own border,
 * corners and shadow, so the frame's are the only ones. The gallery shows the window; the home page
 * shows it flush.
 */
export const SceneFlush = React.createContext(false);

/**
 * An app window around a block: a region the size of the product's own, which narrows with the
 * page. Its parts lay out by container width (`@min-[…]:`), and nothing in it transforms, so the
 * editor's menus, fixed to the viewport, open where the caret is.
 */
export function SceneFrame({
  label,
  styleId,
  className,
  style,
  children,
}: {
  label: string;
  styleId: StyleId;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
  children: React.ReactNode;
}) {
  const flush = React.useContext(SceneFlush);
  return (
    <section
      aria-label={label}
      data-style={styleId}
      className={cn(
        `style-${styleId} @container relative flex w-full flex-col overflow-hidden rounded-xl border shadow-2xl`,
        className,
        flush && "rounded-none border-0 shadow-none",
      )}
      style={{ height: SCENE_HEIGHT, ...style }}
    >
      <StylePortal style={styleId} palette={PALETTES[styleId]}>
        <StyleEmoji styleId={styleId}>{children}</StyleEmoji>
      </StylePortal>
    </section>
  );
}
