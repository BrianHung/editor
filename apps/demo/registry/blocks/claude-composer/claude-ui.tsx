import type { SFIconProps } from "sf-symbols-lib/monochrome";
import type { ComponentProps, ComponentType } from "react";

export type Icon = ComponentType<SFIconProps>;

/** The box's text, and its quieter labels (claude-composer.css). */
export const TEXT = "text-(--claude-text)";
export const MUTED = "text-(--claude-muted)";
export const HOVER = "hover:bg-(--claude-button-hover)";

/** Hover fills it; pressed, or open and hovered, fills it darker. */
export const BUTTON = `inline-flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER} data-popup-open:bg-(--claude-button-hover) active:bg-(--claude-button-active) data-popup-open:hover:bg-(--claude-button-active)`;
/**
 * An icon button over your ghost `Button`: its hover fill, press and icons' size are the
 * --editor-button-* tokens, which the look sets (claude-composer.css); its color is the row's.
 */
export const ICON = `border-0 bg-clip-border font-normal transition-none text-current hover:text-current aria-expanded:text-current hover:bg-[var(--editor-button-hover,var(--editor-hover))] dark:hover:bg-[var(--editor-button-hover,var(--editor-hover))] aria-expanded:bg-[var(--editor-button-hover,var(--editor-hover))] active:not-aria-[haspopup]:translate-y-(--editor-button-press) [&_svg:not([class*='size-'])]:size-[var(--editor-button-icon-size,var(--editor-icon-size))] ${BUTTON} size-7 rounded-[8px]`;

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

/** A button's hint (`EditorTooltip`): near-black in both modes, then the key that does the same, dimmed (claude-composer.css). */
export const TIP = "claude-tip max-w-[232px] text-left";
