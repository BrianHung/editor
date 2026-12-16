import type { SFIconProps } from "sf-symbols-lib/monochrome";
import type { ComponentType, ReactNode } from "react";
import { lightDark as ld } from "@/components/ui/style-portal";

export type Icon = ComponentType<SFIconProps>;

export const TEXT = ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)");
export const MUTED = ld("rgb(0 0 0 / 0.6)", "rgb(255 255 255 / 0.57)");
export const HOVER = "hover:bg-(--claude-button-hover)";

/** Hover fills it; pressed, or open and hovered, fills it darker. */
export const BUTTON = `inline-flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER} data-popup-open:bg-(--claude-button-hover) active:bg-(--claude-button-active) data-popup-open:hover:bg-(--claude-button-active)`;
export const ICON = `${BUTTON} size-7 rounded-[8px]`;

/** Claude's own line glyphs: a 20px box, 1.25px strokes with round ends. */
function Glyph({ children }: { children: ReactNode }) {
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
    >
      {children}
    </svg>
  );
}
export const PlusGlyph = () => (
  <Glyph>
    <path d="M10 3v14M3 10h14" />
  </Glyph>
);
export const MicrophoneGlyph = () => (
  <Glyph>
    <rect x="7" y="2.5" width="6" height="10" rx="3" />
    <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" />
  </Glyph>
);
/** Five bars, dots at the ends, as Claude's voice mode draws them. */
export const VoiceGlyph = () => (
  <Glyph>
    <path d="M2.5 10h0M6.25 7.5v5M10 3.5v13M13.75 6.5v7M17.5 10h0" />
  </Glyph>
);

/** A button's hint (`EditorTooltip`): near-black in both modes, then the key that does the same, dimmed (claude-composer.css). */
export const TIP = "claude-tip max-w-[232px] text-left";
