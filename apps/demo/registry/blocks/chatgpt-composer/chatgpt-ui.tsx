/** A button's fill under the pointer, its focus ring, and its fill while its popup is open. */
export const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
export const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff]";
export const OPEN = "data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";

/**
 * Over your ghost `Button`: its hover fill, its press and its icons' size are the --editor-button-*
 * tokens, which the look sets (chatgpt-composer.css), and its border and weight give way to the box's.
 */
export const BUTTON =
  "border-0 bg-clip-border font-normal transition-none hover:bg-(--editor-button-hover) dark:hover:bg-(--editor-button-hover) aria-expanded:bg-(--editor-button-hover) active:not-aria-[haspopup]:translate-y-(--editor-button-press) [&_svg:not([class*='size-'])]:size-(--editor-button-icon-size)";
