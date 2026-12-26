// Notion's layout: its copy of registry/formatting-toolbar-layout.ts.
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
 * Notion's toolbar: after the selection, below where it ends, once it has rested for 220ms; the block's type, then color, bold, italic, underline and Clear formatting, then link, strikethrough, code and equation, then Comment.
 */
export const formattingToolbarLayout: FormattingToolbarLayout = {
  placement: "after",
  settle: 220,
  groups: [["turn-into"], ["color", "strong", "em", "underline", "clear"], ["link", "strike", "code", "equation"], ["comment", "actions"]],
};
