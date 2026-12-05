import type { ComponentType, CSSProperties } from "react";
import { SF1Square } from "sf-symbols-lib/monochrome/SF1Square";
import { SF2Square } from "sf-symbols-lib/monochrome/SF2Square";
import { SF3Square } from "sf-symbols-lib/monochrome/SF3Square";
import { SFArrowDown } from "sf-symbols-lib/monochrome/SFArrowDown";
import { SFArrowTurnDownLeft } from "sf-symbols-lib/monochrome/SFArrowTurnDownLeft";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFAsterisk } from "sf-symbols-lib/monochrome/SFAsterisk";
import { SFBold } from "sf-symbols-lib/monochrome/SFBold";
import { SFChecklist } from "sf-symbols-lib/monochrome/SFChecklist";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFChevronUp } from "sf-symbols-lib/monochrome/SFChevronUp";
import { SFCurlybracesSquare } from "sf-symbols-lib/monochrome/SFCurlybracesSquare";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFEraser } from "sf-symbols-lib/monochrome/SFEraser";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFItalic } from "sf-symbols-lib/monochrome/SFItalic";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFListTriangle } from "sf-symbols-lib/monochrome/SFListTriangle";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMinus } from "sf-symbols-lib/monochrome/SFMinus";
import { SFPaintbrush } from "sf-symbols-lib/monochrome/SFPaintbrush";
import { SFPencil } from "sf-symbols-lib/monochrome/SFPencil";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFRepeat } from "sf-symbols-lib/monochrome/SFRepeat";
import { SFScissors } from "sf-symbols-lib/monochrome/SFScissors";
import { SFRadicandSquareroot } from "sf-symbols-lib/monochrome/SFRadicandSquareroot";
import { SFStrikethrough } from "sf-symbols-lib/monochrome/SFStrikethrough";
import { SFSum } from "sf-symbols-lib/monochrome/SFSum";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { SFTextformatCharactersDottedunderline } from "sf-symbols-lib/monochrome/SFTextformatCharactersDottedunderline";
import { SFTextQuote } from "sf-symbols-lib/monochrome/SFTextQuote";
import { SFTrash } from "sf-symbols-lib/monochrome/SFTrash";
import { SFUnderline } from "sf-symbols-lib/monochrome/SFUnderline";
import { SFXmark } from "sf-symbols-lib/monochrome/SFXmark";
import { SFArrowLeft } from "sf-symbols-lib/monochrome/SFArrowLeft";
import { SFArrowRight } from "sf-symbols-lib/monochrome/SFArrowRight";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFArrowLeftAndRight } from "sf-symbols-lib/monochrome/SFArrowLeftAndRight";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFTextAlignleft } from "sf-symbols-lib/monochrome/SFTextAlignleft";
import { SFTextAligncenter } from "sf-symbols-lib/monochrome/SFTextAligncenter";
import { SFTextAlignright } from "sf-symbols-lib/monochrome/SFTextAlignright";
import { SFTextBelowPhoto } from "sf-symbols-lib/monochrome/SFTextBelowPhoto";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFPlayRectangle } from "sf-symbols-lib/monochrome/SFPlayRectangle";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { cn } from "@/lib/utils";

/**
 * Every icon the editor's components draw, by what it means. The components import their icons
 * from here and nowhere else, so this file is the one place to change them: point an entry at
 * another component (`bold: Bold` from lucide-react) and every toolbar, menu and handle follows.
 * An icon takes a `className` (its size, a color) and is `aria-hidden` unless told otherwise.
 */
export interface EditorIconProps {
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

export type EditorIcon = ComponentType<EditorIconProps>;

type Glyph = typeof SFBold;

/** Each path in full ink (the artwork's own 85% reads grey beside text), outlined by `--sf-weight` to embolden it. */
const ink =
  "shrink-0 [&_path]:[fill-opacity:1] [&_path]:stroke-current [&_path]:[stroke-width:var(--sf-weight)] [&_path]:[stroke-linejoin:round] [&_path]:[vector-effect:non-scaling-stroke]";

/**
 * An SF symbol, drawn at `scale` of the box its `className` sizes: a symbol's artwork fills its box
 * edge to edge where a Lucide icon leaves a margin, so each is scaled to the size Lucide's would be.
 * Its strokes are thinner than Lucide's, so it is outlined `weight` pixels wider, to sit like the
 * text beside it; 0 for a glyph that is bold already.
 */
function sf(Glyph: Glyph, scale: number, { weight = 0.5, className: own }: { weight?: number; className?: string } = {}): EditorIcon {
  const style = { scale, "--sf-weight": `${weight}px` } as CSSProperties;
  const Icon = ({ className, "aria-hidden": hidden = true }: EditorIconProps) => (
    <Glyph aria-hidden={hidden} className={cn(ink, own, className)} style={style} />
  );
  Icon.displayName = Glyph.displayName;
  return Icon;
}

export const EditorIcons = {
  // Marks
  bold: sf(SFBold, 0.7, { weight: 0 }),
  italic: sf(SFItalic, 0.78),
  underline: sf(SFUnderline, 0.9),
  strikethrough: sf(SFStrikethrough, 0.8),
  code: sf(SFChevronLeftForwardslashChevronRight, 0.85),
  link: sf(SFLink, 0.85),
  unlink: sf(SFScissors, 0.88),
  clearFormatting: sf(SFEraser, 0.8),
  // Blocks
  text: sf(SFTextformat, 0.85),
  heading1: sf(SF1Square, 0.8),
  heading2: sf(SF2Square, 0.8),
  heading3: sf(SF3Square, 0.8),
  bulletList: sf(SFListBullet, 0.85),
  orderedList: sf(SFListNumber, 0.85),
  todoList: sf(SFChecklist, 0.85),
  toggleList: sf(SFListTriangle, 0.85),
  quote: sf(SFTextQuote, 0.85),
  codeBlock: sf(SFCurlybracesSquare, 0.85),
  callout: sf(SFLightbulb, 0.85),
  divider: sf(SFMinus, 0.7),
  mathBlock: sf(SFSum, 0.78),
  mathInline: sf(SFRadicandSquareroot, 0.9),
  table: sf(SFTablecells, 0.85),
  image: sf(SFPhoto, 0.85),
  embed: sf(SFGlobe, 0.9, { weight: 0 }),
  videoEmbed: sf(SFPlayRectangle, 0.85),
  bookmark: sf(SFGlobe, 0.9, { weight: 0 }),
  viewOriginal: sf(SFArrowUpRight, 0.72),
  convert: sf(SFRectangleOnRectangle, 0.85),
  // Actions
  plus: sf(SFPlus, 0.7),
  gripVertical: sf(SFEllipsis, 0.9, { className: "rotate-90" }),
  gripHorizontal: sf(SFEllipsis, 0.9),
  turnInto: sf(SFRepeat, 0.9),
  color: sf(SFPaintbrush, 0.9),
  copy: sf(SFDocumentOnDocument, 0.84),
  edit: sf(SFPencil, 0.9),
  trash: sf(SFTrash, 0.9),
  moveUp: sf(SFArrowUp, 0.72),
  moveDown: sf(SFArrowDown, 0.72),
  moveLeft: sf(SFArrowLeft, 0.72),
  moveRight: sf(SFArrowRight, 0.72),
  // Images
  alignLeft: sf(SFTextAlignleft, 0.85),
  alignCenter: sf(SFTextAligncenter, 0.85),
  alignRight: sf(SFTextAlignright, 0.85),
  fullWidth: sf(SFArrowLeftAndRight, 0.85),
  caption: sf(SFTextBelowPhoto, 0.85),
  replace: sf(SFArrowClockwise, 0.85),
  send: sf(SFArrowUp, 0.78, { weight: 1 }),
  enter: sf(SFArrowTurnDownLeft, 0.8),
  open: sf(SFGlobe, 0.9, { weight: 0 }),
  search: sf(SFMagnifyingglass, 0.85),
  emoji: sf(SFFaceSmiling, 0.9),
  close: sf(SFXmark, 0.6),
  // Find options
  matchCase: sf(SFTextformat, 0.92),
  wholeWord: sf(SFTextformatCharactersDottedunderline, 0.92),
  regex: sf(SFAsterisk, 0.8),
  // Indicators
  check: sf(SFCheckmark, 0.62),
  chevronRight: sf(SFChevronRight, 0.6),
  chevronDown: sf(SFChevronDown, 0.6),
  chevronUp: sf(SFChevronUp, 0.6),
} satisfies Record<string, EditorIcon>;
