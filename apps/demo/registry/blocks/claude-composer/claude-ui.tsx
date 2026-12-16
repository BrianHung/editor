import type { SFIconProps } from "sf-symbols-lib/monochrome";
import { Tooltip } from "@base-ui/react/tooltip";
import { usePortalContainer } from "@editor-components/react";
import type { ComponentType, ReactElement, ReactNode } from "react";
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

/** A button's name under it, near-black in both modes, after 300ms; then the key that does the same, dimmed. */
export function Tip({
  label,
  keys,
  side = "bottom",
  children,
}: {
  label: ReactNode;
  keys?: string | undefined;
  side?: "top" | "bottom" | undefined;
  children: ReactElement;
}) {
  const container = usePortalContainer();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={300} render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side={side} sideOffset={4} collisionPadding={8} className="z-50">
          <Tooltip.Popup className="max-w-[232px] rounded-[6px] bg-(--claude-tip-background) px-2 py-[3px] font-editor font-normal text-[13px] text-white leading-[18px] shadow-(--claude-tip-shadow) outline-none">
            {label}
            {keys && <kbd className="ml-2 font-editor text-[12px] text-[rgb(255_255_255/0.57)]">{keys}</kbd>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
