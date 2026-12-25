// Slack's layout: its copy of registry/formatting-toolbar-layout.ts.
import type { BubblePlacement } from "@editor-components/toolbar/react";

/**
 * A button of the toolbar over the selection, by name: a mark the schema has (`strong`, `em`,
 * `underline`, `strike`, `code`), a block type by its id (`bulleted-list`, `numbered-list`,
 * `divider`), or one of the toolbar's own: the block's type as a menu, named (`turn-into`), by its
 * icon (`block-type`) or as `Aa` (`text-style`); `list` (the lists, as a menu), `marks` (every mark
 * of `marks`), `link`, `equation`, `color`, `clear`, `quote`, `code-block`, `highlight`, `more`
 * (underline, strikethrough, quote and code block, as a menu), `comment` and `actions` (yours). One
 * the editor lacks is left out.
 */
export type FormattingToolbarItem = string;

/** How the toolbar over the selection is laid out. */
export interface FormattingToolbarLayout {
  /** Over the selection, centred (`above`), after it (`after`), or `beside` the text column. */
  placement: BubblePlacement;
  /**
   * How long the selection rests, in milliseconds, before the toolbar opens: a selection still being
   * made, by Shift+Arrow or a drag, shows nothing until it stops. 0 opens it at once.
   */
  settle: number;
  /** The buttons, in groups, with a line between groups. */
  groups: FormattingToolbarItem[][];
}

/**
 * Slack's toolbar: centred over the selection once it has rested for 230ms; bold, italic, underline, strikethrough and the block's type, then link and the lists, then quote, code, code block and divider.
 */
export const formattingToolbarLayout: FormattingToolbarLayout = {
  placement: "above",
  settle: 230,
  groups: [["strong", "em", "underline", "strike", "block-type"], ["link", "numbered-list", "bulleted-list"], ["quote", "code", "code-block", "divider"], ["comment", "actions"]],
};
