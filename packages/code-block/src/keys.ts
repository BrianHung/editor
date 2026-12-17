import { enter, type Extension, keymap, Prec } from "@editor-components/core";
import { leaveCodeAfterBlankLines, leaveCodeBelow, leaveCodeAfterFence } from "./commands";

/*
 * Ways out of a code block from the keyboard, each beside `codeBlock()`, whose Enter is
 * always a new line: `union(codeBlock(), leaveCodeOnTripleEnter(), leaveCodeOnArrowDown())`.
 */

export const leaveCodeOnTripleEnter = (): Extension => Prec.high(enter.handler(leaveCodeAfterBlankLines));

export const leaveCodeOnClosingFence = (): Extension => Prec.high(enter.handler(leaveCodeAfterFence));

export const leaveCodeOnArrowDown = (): Extension => keymap.of({ ArrowDown: leaveCodeBelow });
