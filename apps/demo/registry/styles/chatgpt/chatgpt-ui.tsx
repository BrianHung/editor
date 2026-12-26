// chatgpt's copy of registry/blocks/chatgpt-composer/chatgpt-ui.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
/** A button's fill under the pointer, its focus ring, and its fill while its popup is open. */
export const HOVER = "hover:bg-muted/67.5";
export const RING = "outline-none focus-visible:ring-2 focus-visible:ring-blue-500";
export const OPEN = "data-popup-open:bg-muted/67.5";

/**
 * Over your ghost `Button`: its hover fill, its press and its icons' size are these classes, and its
 * border and weight give way to the box's.
 */
export const BUTTON =
  "border-0 bg-clip-border font-normal transition-none active:not-aria-[haspopup]:translate-y-[1px] [&_svg:not([class*='size-'])]:size-4 bg-primary dark:bg-blue-500/74 text-white hover:text-white hover:bg-muted/67.5 aria-expanded:bg-muted/67.5 active:[&:not([aria-haspopup])]:[translate:none] cn-chatgpt-composer";
