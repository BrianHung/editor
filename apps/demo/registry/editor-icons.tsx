import type { ComponentType, CSSProperties } from "react";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFArrowDown } from "sf-symbols-lib/monochrome/SFArrowDown";
import { SFArrowLeft } from "sf-symbols-lib/monochrome/SFArrowLeft";
import { SFArrowLeftAndRight } from "sf-symbols-lib/monochrome/SFArrowLeftAndRight";
import { SFArrowRight } from "sf-symbols-lib/monochrome/SFArrowRight";
import { SFArrowTurnDownLeft } from "sf-symbols-lib/monochrome/SFArrowTurnDownLeft";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFArrowDownRightAndArrowUpLeft } from "sf-symbols-lib/monochrome/SFArrowDownRightAndArrowUpLeft";
import { SFArrowDownToLine } from "sf-symbols-lib/monochrome/SFArrowDownToLine";
import { SFArrowUpLeftAndArrowDownRight } from "sf-symbols-lib/monochrome/SFArrowUpLeftAndArrowDownRight";
import { SFArrowUpDocument } from "sf-symbols-lib/monochrome/SFArrowUpDocument";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFAsterisk } from "sf-symbols-lib/monochrome/SFAsterisk";
import { SFAt } from "sf-symbols-lib/monochrome/SFAt";
import { SFBold } from "sf-symbols-lib/monochrome/SFBold";
import { SFCalendar } from "sf-symbols-lib/monochrome/SFCalendar";
import { SFChecklist } from "sf-symbols-lib/monochrome/SFChecklist";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFChevronLeft } from "sf-symbols-lib/monochrome/SFChevronLeft";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFChevronUp } from "sf-symbols-lib/monochrome/SFChevronUp";
import { SFCircleDashed } from "sf-symbols-lib/monochrome/SFCircleDashed";
import { SFCube } from "sf-symbols-lib/monochrome/SFCube";
import { SFCurlybraces } from "sf-symbols-lib/monochrome/SFCurlybraces";
import { SFCurlybracesSquare } from "sf-symbols-lib/monochrome/SFCurlybracesSquare";
import { SFDocument } from "sf-symbols-lib/monochrome/SFDocument";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFEraser } from "sf-symbols-lib/monochrome/SFEraser";
import { SFClock } from "sf-symbols-lib/monochrome/SFClock";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFHighlighter } from "sf-symbols-lib/monochrome/SFHighlighter";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFItalic } from "sf-symbols-lib/monochrome/SFItalic";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListBulletIndent } from "sf-symbols-lib/monochrome/SFListBulletIndent";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFMinus } from "sf-symbols-lib/monochrome/SFMinus";
import { SFMinusMagnifyingglass } from "sf-symbols-lib/monochrome/SFMinusMagnifyingglass";
import { SFNumber } from "sf-symbols-lib/monochrome/SFNumber";
import { SFPaintbrush } from "sf-symbols-lib/monochrome/SFPaintbrush";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPaperplaneFill } from "sf-symbols-lib/monochrome/SFPaperplaneFill";
import { SFParagraphsign } from "sf-symbols-lib/monochrome/SFParagraphsign";
import { SFPencil } from "sf-symbols-lib/monochrome/SFPencil";
import { SFPencilLine } from "sf-symbols-lib/monochrome/SFPencilLine";
import { SFPerson } from "sf-symbols-lib/monochrome/SFPerson";
import { SFPerson2 } from "sf-symbols-lib/monochrome/SFPerson2";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFPlayRectangle } from "sf-symbols-lib/monochrome/SFPlayRectangle";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFPlusMagnifyingglass } from "sf-symbols-lib/monochrome/SFPlusMagnifyingglass";
import { SFRadicandSquareroot } from "sf-symbols-lib/monochrome/SFRadicandSquareroot";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { SFRectangleSplit1x2 } from "sf-symbols-lib/monochrome/SFRectangleSplit1x2";
import { SFRectangleSplit2x1 } from "sf-symbols-lib/monochrome/SFRectangleSplit2x1";
import { SFRectangleSplit3x1 } from "sf-symbols-lib/monochrome/SFRectangleSplit3x1";
import { SFRepeat } from "sf-symbols-lib/monochrome/SFRepeat";
import { SFSquareSlash } from "sf-symbols-lib/monochrome/SFSquareSlash";
import { SFStrikethrough } from "sf-symbols-lib/monochrome/SFStrikethrough";
import { SFSliderHorizontal3 } from "sf-symbols-lib/monochrome/SFSliderHorizontal3";
import { SFSum } from "sf-symbols-lib/monochrome/SFSum";
import { SFTablecells } from "sf-symbols-lib/monochrome/SFTablecells";
import { SFTextAligncenter } from "sf-symbols-lib/monochrome/SFTextAligncenter";
import { SFTextAlignleft } from "sf-symbols-lib/monochrome/SFTextAlignleft";
import { SFTextAlignright } from "sf-symbols-lib/monochrome/SFTextAlignright";
import { SFTextBelowPhoto } from "sf-symbols-lib/monochrome/SFTextBelowPhoto";
import { SFTextBubble } from "sf-symbols-lib/monochrome/SFTextBubble";
import { SFTextQuote } from "sf-symbols-lib/monochrome/SFTextQuote";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { SFTextformatCharactersDottedunderline } from "sf-symbols-lib/monochrome/SFTextformatCharactersDottedunderline";
import { SFTrash } from "sf-symbols-lib/monochrome/SFTrash";
import { SFUnderline } from "sf-symbols-lib/monochrome/SFUnderline";
import { SFVideo } from "sf-symbols-lib/monochrome/SFVideo";
import { SFXmark } from "sf-symbols-lib/monochrome/SFXmark";
import { cn } from "@/lib/utils";

/**
 * Every icon the editor's components draw, by what it means. The components import their icons
 * from here and nowhere else, so this file is the one place to change them: point an entry at
 * another component (`bold: Bold` from lucide-react) and every toolbar, menu and handle follows.
 * An icon takes a `className` (its size, a color) and is `aria-hidden` unless told otherwise.
 */
export interface EditorIconProps {
  /** Its size and color: `size-4`, `text-muted-foreground`. */
  className?: string | undefined;
  /** Hidden from screen readers unless set false, for an icon that is the only content of a labelled control. Default true. */
  "aria-hidden"?: boolean | "true" | "false" | undefined;
}

export type EditorIcon = ComponentType<EditorIconProps>;

type Glyph = typeof SFBold;

/**
 * --editor-icon-size unless its className sizes it, each path in full ink (the artwork's own 85% reads
 * grey beside text), outlined 0.25px to embolden it, or by the symbol's own `--sf-weight`.
 */
const ink =
  "size-(--editor-icon-size) shrink-0 [&_path]:[fill-opacity:1] [&_path]:stroke-current [&_path]:[stroke-width:var(--sf-weight,0.25px)] [&_path]:[stroke-linejoin:round] [&_path]:[vector-effect:non-scaling-stroke]";

/** Each symbol's artwork, in its own units: the box it is cropped to. */
const ARTWORK: Record<string, [width: number, height: number]> = {
  SFArrowClockwise: [22.42, 30.01],
  SFArrowDown: [19.27, 23.68],
  SFArrowLeft: [23.76, 18.92],
  SFArrowLeftAndRight: [24.83, 15.38],
  SFArrowRight: [23.76, 18.92],
  SFArrowTurnDownLeft: [23.96, 20.69],
  SFArrowUp: [19.27, 23.68],
  SFArrowDownRightAndArrowUpLeft: [24.97, 25.26],
  SFArrowDownToLine: [19.27, 25.63],
  SFArrowUpLeftAndArrowDownRight: [24.24, 23.9],
  SFArrowUpDocument: [21.33, 26.92],
  SFArrowUpRight: [18.86, 18.47],
  SFAsterisk: [22.89, 26.08],
  SFAt: [26.46, 27.74],
  SFBold: [15.05, 18.06],
  SFCalendar: [25.38, 22.98],
  SFChecklist: [28.35, 25.44],
  SFCheckmark: [21.68, 21.83],
  SFChevronDown: [21.69, 12.96],
  SFChevronLeft: [14.87, 21.32],
  SFChevronLeftForwardslashChevronRight: [35.08, 23.75],
  SFChevronRight: [14.87, 21.32],
  SFChevronUp: [21.69, 12.86],
  SFCircleDashed: [25.8, 25.46],
  SFCube: [25.23, 27.92],
  SFCurlybraces: [23.37, 26.1],
  SFCurlybracesSquare: [23.32, 22.96],
  SFEllipsis: [23.16, 4.58],
  SFDocument: [21.33, 26.92],
  SFDocumentOnDocument: [25.95, 31.51],
  SFEraser: [25.11, 24.94],
  SFClock: [25.8, 25.46],
  SFFaceSmiling: [25.8, 25.46],
  SFHighlighter: [26.47, 26.4],
  SFGlobe: [25.8, 25.46],
  SFItalic: [13.29, 18.08],
  SFLightbulb: [17.01, 29.91],
  SFLink: [26.69, 26.59],
  SFPaperclip: [23.99, 27.07],
  SFPencilLine: [27.08, 23.1],
  SFListBullet: [25.48, 18.19],
  SFListBulletIndent: [31.66, 18.19],
  SFListNumber: [25.48, 21.34],
  SFMagnifyingglass: [24.77, 24.64],
  SFMicrophone: [17.96, 28.66],
  SFMinus: [20.92, 1.94],
  SFMinusMagnifyingglass: [24.77, 24.64],
  SFNumber: [22.88, 24.72],
  SFPaintbrush: [26.75, 29.63],
  SFPaperplaneFill: [27.75, 27.37],
  SFParagraphsign: [20.17, 23.68],
  SFPencil: [20.39, 19.98],
  SFPerson: [22.19, 23.13],
  SFPerson2: [37.67, 26.22],
  SFPhoto: [29.95, 22.96],
  SFPlayRectangle: [29.95, 22.96],
  SFPlus: [20.92, 20.58],
  SFPlusMagnifyingglass: [24.77, 24.64],
  SFRadicandSquareroot: [26.16, 21.88],
  SFRectangleOnRectangle: [31.43, 25.09],
  SFRectangleSplit1x2: [29.95, 22.96],
  SFRectangleSplit2x1: [29.95, 22.96],
  SFRectangleSplit3x1: [29.95, 22.96],
  SFRepeat: [26.51, 22.04],
  SFSquareSlash: [28.24, 27.87],
  SFStrikethrough: [20.68, 18.7],
  SFSliderHorizontal3: [25.48, 21.28],
  SFSum: [14.87, 23.21],
  SFTablecells: [29.95, 22.96],
  SFTextAligncenter: [25.48, 21.53],
  SFTextAlignleft: [25.48, 21.53],
  SFTextAlignright: [25.48, 21.53],
  SFTextBelowPhoto: [26.24, 31.9],
  SFTextBubble: [27.87, 27.28],
  SFTextQuote: [25.48, 21.53],
  SFTextformat: [28.96, 18.62],
  SFTextformatCharactersDottedunderline: [42.25, 26.28],
  SFTrash: [24.57, 30.03],
  SFUnderline: [14.8, 26.18],
  SFVideo: [32.5, 20.63],
  SFXmark: [20.12, 19.78],
};

/**
 * How much of its box a symbol covers, sized by eye rather than by its longer side: each is scaled
 * so the square root of its area is `AREA` of the box, as icon sets drawn on one grid look the same
 * weight, and never past `REACH` of the box on its longer side. Fitting the longer side instead makes
 * a wide `</>` or `…` short and a tall copy icon big beside a compact B.
 */
const AREA = 0.68;
const REACH = 0.92;

/**
 * An SF symbol in a box its `className` sizes, by `AREA` and centred: each symbol's artwork is
 * cropped to itself, so drawn edge to edge every one would be a different size. Its strokes are
 * outlined 0.25px wider, to sit with the text beside it, or `weight` pixels for this
 * symbol alone: 0 for a glyph that is bold already. A `directional` glyph points along the line (a
 * chevron to a submenu, a return arrow), so right to left it is mirrored.
 */
function sf(
  Glyph: Glyph,
  { weight, className: own, directional = false }: { weight?: number | undefined; className?: string | undefined; directional?: boolean } = {},
): EditorIcon {
  const name = Glyph.displayName ?? "";
  const [width, height] = ARTWORK[name] ?? [24, 24];
  const side = Math.max(Math.sqrt(width * height) / AREA, Math.max(width, height) / REACH);
  const viewBox = `${(width - side) / 2} ${(height - side) / 2} ${side} ${side}`;
  const style: CSSProperties & { "--sf-weight"?: string } = weight === undefined ? {} : { "--sf-weight": `${weight}px` };
  const Icon = ({ className, "aria-hidden": hidden = true }: EditorIconProps) => (
    <Glyph aria-hidden={hidden} viewBox={viewBox} className={cn(ink, directional && "rtl:-scale-x-100", own, className)} style={style} />
  );
  Icon.displayName = name;
  return Icon;
}

const dots = (vertical: boolean) => [-6.5, 0, 6.5].flatMap((along) => [-3, 3].map((across) => (vertical ? [across, along] : [along, across])));

/**
 * Six dots in two rows of three, the handle people know for dragging: 3.5 units wide, 6 apart across
 * and 6.5 along, as heavy as the `+` beside it. SF Symbols has no such glyph (its ellipsis is three), so it is drawn here; `vertical`
 * stands the rows upright.
 */
function Grip({ vertical, className, "aria-hidden": hidden = true }: EditorIconProps & { vertical: boolean }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: an icon beside a labelled control, hidden from assistive tech by default
    <svg aria-hidden={hidden} viewBox="-12 -12 24 24" fill="currentColor" className={cn(ink, className)}>
      {dots(vertical).map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={1.75} />
      ))}
    </svg>
  );
}
/**
 * A heading's level, H with the level beside it, lowered: SF Symbols has only
 * the level in a box, so it is drawn here in strokes (no text, so a row's name stays its label).
 * `toggle` puts the toggle's triangle before it.
 */
/** The levels' digits as strokes, set low beside the H, in the box an H's right half leaves. */
const DIGITS = {
  1: "M5 2.6 L6.9 1.2 V8",
  2: "M4.6 2.7 C5 1.4 8.7 1.1 8.7 3.3 C8.7 5 5 6.1 4.6 8 H8.9",
  3: "M4.8 1.6 H8.5 L6.4 4.2 C8.3 4.1 9 5.1 9 6.2 C9 8.3 5.7 8.7 4.6 7.3",
  4: "M7.8 8 V1.4 L4.4 6.1 H9.2",
} as const;

function Heading({ level, toggle = false, className, "aria-hidden": hidden = true }: EditorIconProps & { level: 1 | 2 | 3 | 4; toggle?: boolean }) {
  const shift = toggle ? 3 : 0;
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: an icon beside a labelled row, hidden from assistive tech by default
    <svg aria-hidden={hidden} viewBox="-12 -12 24 24" fill="none" stroke="currentColor" className={cn("size-(--editor-icon-size) shrink-0", className)}>
      {toggle && <path d="M-11.5 -3.5 L-7 0 L-11.5 3.5 Z" fill="currentColor" stroke="none" />}
      <path d={`M${-8 + shift} -7 V7 M${1 + shift} -7 V7 M${-8 + shift} 0 H${1 + shift}`} strokeWidth={1.9} strokeLinecap="round" />
      <path d={DIGITS[level]} transform={`translate(${shift} 0)`} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
/** Text: a plain T in the headings' strokes. */
function Text({ className, "aria-hidden": hidden = true }: EditorIconProps) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: an icon beside a labelled row, hidden from assistive tech by default
    <svg aria-hidden={hidden} viewBox="-12 -12 24 24" fill="none" stroke="currentColor" className={cn("size-(--editor-icon-size) shrink-0", className)}>
      <path d="M-6.5 -7 H6.5 M0 -7 V7" strokeWidth={1.9} strokeLinecap="round" />
    </svg>
  );
}
/**
 * A toggle list: a toggle's triangle before its line, and the lines folded under it, in the headings'
 * strokes. SF Symbols' list.triangle sets its triangles as small as bullets, so it reads as a bulleted list.
 */
function ToggleList({ className, "aria-hidden": hidden = true }: EditorIconProps) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: an icon beside a labelled row, hidden from assistive tech by default
    <svg aria-hidden={hidden} viewBox="-12 -12 24 24" fill="none" stroke="currentColor" className={cn("size-(--editor-icon-size) shrink-0", className)}>
      <path d="M-10 -9.5 L-5 -6 L-10 -2.5 Z" fill="currentColor" stroke="none" />
      <path d="M-1 -6 H10 M-1 1 H10 M-1 8 H6" strokeWidth={1.9} strokeLinecap="round" />
    </svg>
  );
}
const Heading1 = (props: EditorIconProps) => <Heading level={1} {...props} />;
const Heading2 = (props: EditorIconProps) => <Heading level={2} {...props} />;
const Heading3 = (props: EditorIconProps) => <Heading level={3} {...props} />;
const Heading4 = (props: EditorIconProps) => <Heading level={4} {...props} />;
const ToggleHeading1 = (props: EditorIconProps) => <Heading level={1} toggle {...props} />;
const ToggleHeading2 = (props: EditorIconProps) => <Heading level={2} toggle {...props} />;
const ToggleHeading3 = (props: EditorIconProps) => <Heading level={3} toggle {...props} />;
const ToggleHeading4 = (props: EditorIconProps) => <Heading level={4} toggle {...props} />;

const ChevronDown = sf(SFChevronDown);
/** A dropdown button's chevron: smaller and quieter than the button's own icon. */
const Dropdown = ({ className, ...props }: EditorIconProps) => <ChevronDown className={cn("size-(--editor-icon-size-xs) opacity-60", className)} {...props} />;
const GripVertical = (props: EditorIconProps) => <Grip vertical {...props} />;
const GripHorizontal = (props: EditorIconProps) => <Grip vertical={false} {...props} />;

export const EditorIcons = {
  // Marks
  bold: sf(SFBold, { weight: 0 }),
  italic: sf(SFItalic),
  underline: sf(SFUnderline),
  strikethrough: sf(SFStrikethrough),
  code: sf(SFChevronLeftForwardslashChevronRight),
  link: sf(SFLink),
  unlink: sf(SFTrash),
  clearFormatting: sf(SFEraser),
  textFormat: sf(SFTextformat),
  // Blocks
  text: Text,
  heading1: Heading1,
  heading2: Heading2,
  heading3: Heading3,
  heading4: Heading4,
  bulletList: sf(SFListBullet),
  orderedList: sf(SFListNumber),
  todoList: sf(SFChecklist),
  toggleList: ToggleList,
  toggleHeading1: ToggleHeading1,
  toggleHeading2: ToggleHeading2,
  toggleHeading3: ToggleHeading3,
  toggleHeading4: ToggleHeading4,
  quote: sf(SFTextQuote),
  codeBlock: sf(SFCurlybracesSquare),
  callout: sf(SFLightbulb),
  divider: sf(SFMinus),
  mathBlock: sf(SFSum),
  mathInline: sf(SFRadicandSquareroot),
  table: sf(SFTablecells),
  image: sf(SFPhoto),
  embed: sf(SFGlobe, { weight: 0 }),
  videoEmbed: sf(SFPlayRectangle),
  bookmark: sf(SFGlobe, { weight: 0 }),
  viewOriginal: sf(SFArrowUpRight),
  convert: sf(SFRectangleOnRectangle),
  columns2: sf(SFRectangleSplit2x1),
  columns3: sf(SFRectangleSplit3x1),
  tableOfContents: sf(SFListBulletIndent),
  // Actions
  plus: sf(SFPlus),
  gripVertical: GripVertical,
  gripHorizontal: GripHorizontal,
  turnInto: sf(SFRepeat),
  color: sf(SFPaintbrush),
  copy: sf(SFDocumentOnDocument),
  edit: sf(SFPencil),
  trash: sf(SFTrash),
  comment: sf(SFTextBubble),
  suggest: sf(SFPencilLine),
  more: sf(SFEllipsis),
  moveUp: sf(SFArrowUp),
  moveDown: sf(SFArrowDown),
  moveTo: sf(SFArrowUpRight),
  moveLeft: sf(SFArrowLeft),
  moveRight: sf(SFArrowRight),
  // Images
  alignLeft: sf(SFTextAlignleft),
  alignCenter: sf(SFTextAligncenter),
  alignRight: sf(SFTextAlignright),
  fullWidth: sf(SFArrowLeftAndRight),
  caption: sf(SFTextBelowPhoto),
  // Code blocks
  wrap: sf(SFArrowTurnDownLeft, { directional: true }),
  language: sf(SFCurlybraces),
  // A diagram's code block: its code, its diagram, or both
  showCode: sf(SFChevronLeftForwardslashChevronRight),
  showPreview: sf(SFPhoto),
  showSplit: sf(SFRectangleSplit1x2),
  // An expanded diagram
  expand: sf(SFArrowUpLeftAndArrowDownRight),
  collapse: sf(SFArrowDownRightAndArrowUpLeft),
  zoomIn: sf(SFPlusMagnifyingglass),
  zoomOut: sf(SFMinusMagnifyingglass),
  download: sf(SFArrowDownToLine),
  replace: sf(SFArrowClockwise),
  // Files
  file: sf(SFArrowUpDocument),
  send: sf(SFArrowUp, { weight: 1 }),
  enter: sf(SFArrowTurnDownLeft, { directional: true }),
  open: sf(SFGlobe, { weight: 0 }),
  search: sf(SFMagnifyingglass),
  emoji: sf(SFFaceSmiling),
  close: sf(SFXmark),
  // Find options
  matchCase: sf(SFTextformat),
  wholeWord: sf(SFTextformatCharactersDottedunderline),
  regex: sf(SFAsterisk),
  findOptions: sf(SFSliderHorizontal3),
  // Indicators
  check: sf(SFCheckmark),
  chevronLeft: sf(SFChevronLeft, { directional: true }),
  chevronRight: sf(SFChevronRight, { directional: true }),
  chevronDown: ChevronDown,
  dropdown: Dropdown,
  chevronUp: sf(SFChevronUp),
  // Message boxes
  at: sf(SFAt),
  attach: sf(SFPaperclip),
  videoClip: sf(SFVideo),
  microphone: sf(SFMicrophone),
  shortcuts: sf(SFSquareSlash),
  sendPlane: sf(SFPaperplaneFill, { weight: 0 }),
  paragraph: sf(SFParagraphsign),
  horizontalRule: sf(SFRectangleSplit1x2),
  // What a mention points at, by kind
  person: sf(SFPerson),
  group: sf(SFPerson2),
  page: sf(SFDocument),
  issue: sf(SFCircleDashed),
  project: sf(SFCube),
  channel: sf(SFNumber),
  date: sf(SFCalendar),
  schedule: sf(SFClock),
  highlight: sf(SFHighlighter),
} satisfies Record<string, EditorIcon>;
