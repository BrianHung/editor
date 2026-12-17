import { enter, type Extension, keymap, Prec } from "@editor-components/core";
import { leaveCodeAfterBlankLines, leaveCodeBelow, leaveCodeAfterFence } from "./commands";

/*
 * Ways out of a code block from the keyboard, each beside `codeBlock()`, whose Enter is
 * always a new line: `union(codeBlock(), leaveCodeOnTripleEnter(), leaveCodeOnArrowDown())`.
 */

/**
 * Enter on a second blank line at the block's end leaves it, dropping them (`leaveCodeAfterBlankLines`).
 * Above the block's own Enter, which would start a third.
 */
export const leaveCodeOnTripleEnter = (): Extension => Prec.high(enter.handler(leaveCodeAfterBlankLines));

/** Enter on a last line of only ```` ``` ```` leaves the block, as a closing fence does in Markdown (`leaveCodeAfterFence`). */
export const leaveCodeOnClosingFence = (): Extension => Prec.high(enter.handler(leaveCodeAfterFence));

/** ↓ on the last line of a block that ends the document starts a paragraph after it (`leaveCodeBelow`). */
export const leaveCodeOnArrowDown = (): Extension => keymap.of({ ArrowDown: leaveCodeBelow });
