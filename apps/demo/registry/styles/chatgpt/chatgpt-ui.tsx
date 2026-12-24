// chatgpt's copy of registry/blocks/chatgpt-composer/chatgpt-ui.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
/** A button's fill under the pointer, its focus ring, and its fill while its popup is open. */
export const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
export const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff]";
export const OPEN = "data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";

/**
 * Over your ghost `Button`: its hover fill, its press and its icons' size are these classes, and its
 * border and weight give way to the box's.
 */
export const BUTTON =
  "border-0 bg-clip-border font-normal transition-none active:not-aria-[haspopup]:translate-y-[1px] [&_svg:not([class*='size-'])]:size-4 bg-[color:#2c67c5] text-[color:#fff] hover:text-[color:#fff] hover:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] dark:hover:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] aria-expanded:bg-[color:light-dark(rgb(0_0_0_/_0.05),_rgb(255_255_255_/_0.1))] active:[&:not([aria-haspopup])]:[translate:none] cn-chatgpt-composer";
