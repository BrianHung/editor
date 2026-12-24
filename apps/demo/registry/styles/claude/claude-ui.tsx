// claude's copy of registry/blocks/claude-composer/claude-ui.tsx, written by `npm run build:styles` from it and registry/styles/claude.ts: edit those.
import type { SFIconProps } from "sf-symbols-lib/monochrome";
import type { ComponentProps, ComponentType } from "react";

export type Icon = ComponentType<SFIconProps>;

/** The box's text, and its quieter labels. */
export const TEXT = "text-foreground";
export const MUTED = "text-muted-foreground";
export const HOVER = "hover:bg-muted-foreground/15";

/** Hover fills it; pressed, or open and hovered, fills it darker. */
export const BUTTON = `inline-flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-primary ${HOVER} data-popup-open:bg-muted-foreground/15 active:bg-muted-foreground/24.5 data-popup-open:hover:bg-muted-foreground/24.5`;
/**
 * An icon button over your ghost `Button`: its hover fill, press and icons' size are these classes;
 * its color is the row's.
 */
export const ICON = `border-0 bg-clip-border font-normal transition-none text-current hover:text-current aria-expanded:text-current active:not-aria-[haspopup]:translate-y-[1px] [&_svg:not([class*='size-'])]:size-4 hover:bg-muted-foreground/15 aria-expanded:bg-muted-foreground/15 active:[&:not([aria-haspopup])]:[translate:none] cn-claude-composer-icon ${BUTTON} size-7 rounded-[8px]`;

/** Claude's own line glyphs: a 20px box, 1.25px strokes with round ends. */
function Glyph({ className, ...props }: ComponentProps<"svg">) {
  return (
    <svg
      aria-hidden
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    />
  );
}
export const PlusGlyph = (props: ComponentProps<"svg">) => (
  <Glyph data-slot="claude-composer-plus-glyph" {...props}>
    <path d="M10 3v14M3 10h14" />
  </Glyph>
);
export const MicrophoneGlyph = (props: ComponentProps<"svg">) => (
  <Glyph data-slot="claude-composer-microphone-glyph" {...props}>
    <rect x="7" y="2.5" width="6" height="10" rx="3" />
    <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" />
  </Glyph>
);
/** Five bars, dots at the ends, as Claude's voice mode draws them. */
export const VoiceGlyph = (props: ComponentProps<"svg">) => (
  <Glyph data-slot="claude-composer-voice-glyph" {...props}>
    <path d="M2.5 10h0M6.25 7.5v5M10 3.5v13M13.75 6.5v7M17.5 10h0" />
  </Glyph>
);

/** A button's hint (`EditorTooltip`): near-black in both modes, then the key that does the same, dimmed. */
export const TIP = "claude-tip max-w-[232px] text-start";
