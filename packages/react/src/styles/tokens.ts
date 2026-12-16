/*
 * Every public --editor-* token in one place: what a part reads, a look sets or a part builds.
 * tokens.css (the defaults, and the docs) and tokens.stylex.ts are written from it (`npm run
 * gen:tokens -w @editor-components/react`). `npm run check` refuses a token a stylesheet, look or
 * part names that isn't here, a token here that no part reads or sets, and a read whose fallback
 * isn't the one declared. It is public API: a token here is one you can set, and keeps its meaning.
 * What the registry's parts build for themselves (--editor-outer-*) isn't, and no look may set it.
 */

/** An --editor-* name. */
export type TokenName = `--editor-${string}`;

/** One token: its default, or, left unset, the token a part reads in its place. */
export interface TokenSpec<Name extends TokenName = TokenName> {
  readonly name: Name;
  /** The default tokens.css sets on the root. None leaves the token unset, for a look to set. */
  readonly value?: string;
  /** The token read in its place while it is unset. */
  readonly fallback?: TokenName;
}

/** Tokens that go together, and what they do. */
export interface TokenGroup<Name extends TokenName = TokenName> {
  readonly doc: string;
  readonly tokens: readonly TokenSpec<Name>[];
}

// Each group keeps its tokens' names as literal types, for `EditorToken`; its doc and values stay strings.
const group = <const Name extends TokenName>(doc: string, tokens: readonly TokenSpec<Name>[]): TokenGroup<Name> => ({ doc, tokens });

const groups = [
  group("The text", [
    { name: "--editor-foreground", value: "light-dark(#171717, #fafafa)" },
    { name: "--editor-muted", value: "light-dark(#737373, #a3a3a3)" },
    { name: "--editor-accent", value: "light-dark(#2563eb, #60a5fa)" },
  ]),
  group(
    "Unset, with a fallback: --editor-placeholder, the hint in an empty block, an empty toggle and a caption. It " +
      "fades by its color alone, never by opacity.",
    [{ name: "--editor-placeholder", fallback: "--editor-muted" }],
  ),
  group(
    "Unset, with a fallback: --editor-focus-ring, a focused control's ring, a box-shadow: shadcn's 3px in its " +
      "--ring, darkened toward --editor-foreground so it holds 3:1 with no border beside it",
    [{ name: "--editor-focus-ring" }],
  ),
  group("An error's text: a diagram that doesn't parse", [
    { name: "--editor-error", value: "light-dark(#b91c1c, #f87171)" },
    { name: "--editor-link", value: "currentColor" },
  ]),
  group("How far a link's underline is under its text. Unset, with a fallback: the underline's color, --editor-link-underline", [
    { name: "--editor-link-underline-offset", value: "3px" },
    { name: "--editor-link-underline-thickness", value: "auto" },
    { name: "--editor-link-underline", fallback: "--editor-muted" },
  ]),
  group("A link's opacity: a style that fades links rather than colors them", [{ name: "--editor-link-opacity", value: "1" }]),
  group("Commented text (@editor-components/comments), and the comment that is open", [
    { name: "--editor-comment-background", value: "light-dark(rgb(234 179 8 / 0.2), rgb(250 204 21 / 0.16))" },
    { name: "--editor-comment-active-background", value: "light-dark(rgb(234 179 8 / 0.42), rgb(250 204 21 / 0.34))" },
  ]),
  group("A line under commented text, as a border (`2px solid …`), and the room between it and the text", [
    { name: "--editor-comment-underline", value: "none" },
    { name: "--editor-comment-underline-offset", value: "0" },
  ]),
  group('Suggested edits (the "suggest" mode): inserted text, and deleted text, struck through', [
    { name: "--editor-suggestion-inserted", value: "light-dark(#15803d, #4ade80)" },
    { name: "--editor-suggestion-inserted-background", value: "light-dark(rgb(22 163 74 / 0.1), rgb(74 222 128 / 0.12))" },
    { name: "--editor-suggestion-deleted", value: "light-dark(#b91c1c, #f87171)" },
    { name: "--editor-border", value: "light-dark(#e5e5e5, #2e2e2e)" },
    { name: "--editor-code-background", value: "light-dark(#f5f5f5, #262626)" },
    { name: "--editor-code-foreground", value: "currentColor" },
  ]),
  group(
    "Code in a line: around its text, and its corners. Unset: --editor-code-inline-line-height (inherits the " +
      "text's) and --editor-code-inline-font-size (0.85em)",
    [
      { name: "--editor-code-inline-padding", value: "0.1em 0.3em" },
      { name: "--editor-code-inline-radius", value: "0.25em" },
      { name: "--editor-code-inline-border" },
      { name: "--editor-code-inline-decoration-break" },
      { name: "--editor-code-inline-font-size" },
      { name: "--editor-code-inline-line-height" },
      { name: "--editor-code-inline-shadow" },
    ],
  ),
  group(
    "A code block: around its code, above and below and at the sides. Unset, with fallbacks: " +
      "--editor-code-block-background, --editor-code-block-foreground (the text's), --editor-code-block-radius, " +
      "--editor-code-tab-size, a tab's width (the page's), --editor-code-block-font-size (0.85em) and -line-height " +
      "(the text's), and --editor-code-block-margin-block, the room around a block at the top level (the boxes'; a " +
      "captioned block is a figure, and keeps them)",
    [
      { name: "--editor-code-block-padding-block", value: "1rem" },
      { name: "--editor-code-block-padding-inline", value: "1rem" },
      { name: "--editor-code-block-background", fallback: "--editor-code-background" },
      { name: "--editor-code-block-first-margin-start" },
      { name: "--editor-code-block-font-size" },
      { name: "--editor-code-block-foreground" },
      { name: "--editor-code-block-line-height" },
      { name: "--editor-code-block-margin-block" },
      { name: "--editor-code-block-margin-inline-end", fallback: "--editor-box-margin-inline" },
      { name: "--editor-code-block-radius", fallback: "--editor-radius" },
      { name: "--editor-code-tab-size" },
    ],
  ),
  group("How a code block's lines break until it is set to wrap (Wrap code): pre scrolls them sideways, pre-wrap wraps them", [
    { name: "--editor-code-white-space", value: "pre" },
  ]),
  group(
    "A code block's header: its row, and so each action's square button; where it sits in the block, the room " +
      "between its buttons, and how much it adds above the code's padding (0px sets it in the padding): here the code " +
      "starts just under the row, which shows only on hover. Unset, with a fallback: " +
      "--editor-code-header-active-foreground, a hovered or pressed button's color (to --editor-foreground)",
    [
      { name: "--editor-code-header-height", value: "1.5rem" },
      { name: "--editor-code-header-inset", value: "0.375rem 0.375rem auto" },
      { name: "--editor-code-header-gap", value: "0px" },
      { name: "--editor-code-header-space", value: "0.875rem" },
      { name: "--editor-code-header-hover", value: "light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.08))" },
      { name: "--editor-code-header-active-foreground", fallback: "--editor-foreground" },
      { name: "--editor-code-header-bar-background" },
      { name: "--editor-code-header-bar-border" },
      { name: "--editor-code-header-bar-padding" },
      { name: "--editor-code-header-bar-radius" },
      { name: "--editor-code-header-foreground", fallback: "--editor-muted" },
      { name: "--editor-code-header-justify" },
      { name: "--editor-code-header-line-height", fallback: "--editor-code-header-height" },
      { name: "--editor-code-header-radius" },
      { name: "--editor-code-header-rest-opacity" },
    ],
  ),
  group("A code block's Delete, after a rule, at the end of its header: hidden unless a style shows it (flex)", [
    { name: "--editor-code-delete-display", value: "none" },
  ]),
  group("Unset, with a fallback: --editor-code-separator, the rule before Delete (to --editor-border)", [
    { name: "--editor-code-separator", fallback: "--editor-border" },
  ]),
  group(
    "A code block's line numbers (defineCodeBlockViews({ lineNumbers })): hidden unless a style shows them (block), " +
      "and the room between them and the code. Unset, with a fallback: their color, " +
      "--editor-code-line-number-foreground",
    [
      { name: "--editor-code-line-numbers-display", value: "none" },
      { name: "--editor-code-gutter-gap", value: "1rem" },
      { name: "--editor-code-line-number-foreground", fallback: "--editor-muted" },
    ],
  ),
  group("An expanded diagram, over the page: the backdrop, the room around it, and the zoom bar near the bottom", [
    { name: "--editor-diagram-backdrop", value: "rgb(15 15 15 / 0.8)" },
    { name: "--editor-diagram-inset", value: "32px" },
    { name: "--editor-diagram-bar-offset", value: "30px" },
    { name: "--editor-diagram-bar-background", value: "rgb(0 0 0 / 0.62)" },
    { name: "--editor-diagram-bar-foreground", value: "rgb(240 239 237)" },
    { name: "--editor-diagram-bar-muted", value: "rgb(255 255 255 / 0.5)" },
    { name: "--editor-diagram-bar-hover", value: "rgb(255 255 255 / 0.1)" },
    { name: "--editor-diagram-bar-radius", value: "4px" },
  ]),
  group("A code block's caption, under it. Unset, with a fallback: --editor-code-caption-foreground", [
    { name: "--editor-code-caption-padding", value: "0.375rem 0 0.375rem 0.125rem" },
    { name: "--editor-code-caption-font-size", value: "0.875em" },
    { name: "--editor-code-caption-line-height", value: "1.4" },
    { name: "--editor-code-caption-foreground", fallback: "--editor-muted" },
  ]),
  group(
    "A quote: around its text, inside its rule. Unset, with fallbacks: --editor-quote-border, its rule (3px solid " +
      "currentColor), and --editor-quote-foreground, its text's color (the page's)",
    [{ name: "--editor-quote-padding", value: "0 0 0 0.9em" }, { name: "--editor-quote-border" }, { name: "--editor-quote-foreground" }],
  ),
  group("A divider: the room above and below its line. Unset, with a fallback: the line's color, --editor-divider", [
    { name: "--editor-divider-margin-block", value: "0.75rem" },
    { name: "--editor-divider", fallback: "--editor-border" },
  ]),
  group(
    "Callouts, from defineCallout: around the icon and the text, between them, and the text's own room; the icon's " +
      "box (auto: as its glyph), and how far down it sits. Unset, with fallbacks: --editor-callout-background, " +
      "--editor-callout-border (none), --editor-callout-radius and --editor-callout-icon-font-size (the text's)",
    [
      { name: "--editor-callout-padding", value: "1rem" },
      { name: "--editor-callout-gap", value: "0.5rem" },
      { name: "--editor-callout-body-padding", value: "0px" },
      { name: "--editor-callout-icon-size", value: "auto" },
      { name: "--editor-callout-icon-offset-y", value: "0px" },
      { name: "--editor-callout-background", fallback: "--editor-code-background" },
      { name: "--editor-callout-border" },
      { name: "--editor-callout-icon-font-size" },
      { name: "--editor-callout-radius", fallback: "--editor-radius" },
    ],
  ),
  group("Code's colors, with @editor-components/code-highlights' cssVariablesTheme; Pierre Light and Dark", [
    { name: "--editor-code-text", value: "currentColor" },
    { name: "--editor-code-comment", value: "#737373" },
    { name: "--editor-code-keyword", value: "light-dark(#d32a61, #ff678d)" },
    { name: "--editor-code-operator", value: "#08c0ef" },
    { name: "--editor-code-punctuation", value: "#636363" },
    { name: "--editor-code-string", value: "light-dark(#199f43, #5ecc71)" },
    { name: "--editor-code-regex", value: "light-dark(#17a5af, #64d1db)" },
    { name: "--editor-code-number", value: "light-dark(#1ca1c7, #68cdf2)" },
    { name: "--editor-code-constant", value: "light-dark(#d5a910, #ffd452)" },
    { name: "--editor-code-function", value: "light-dark(#693acf, #9d6afb)" },
    { name: "--editor-code-type", value: "light-dark(#a631be, #d568ea)" },
    { name: "--editor-code-variable", value: "light-dark(#d47628, #ffa359)" },
    { name: "--editor-code-property", value: "light-dark(#d47628, #ffa359)" },
    { name: "--editor-code-attribute", value: "light-dark(#18a46c, #60d199)" },
    { name: "--editor-code-tag", value: "light-dark(#d5512f, #ff855e)" },
    { name: "--editor-code-comment-font-style" },
  ]),
  group("Unset, with a fallback: --editor-code-class, a class where one is named or made, `class Foo` and `new Foo` (to --editor-code-type)", [
    { name: "--editor-code-class" },
  ]),
  group("--font-sans and --font-mono are Tailwind's theme variables, when the page has them", [
    { name: "--editor-font", value: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)" },
    { name: "--editor-font-mono", value: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)" },
    { name: "--editor-font-size", value: "1rem" },
    { name: "--editor-line-height", value: "1.5" },
    { name: "--editor-font-weight", value: "400" },
  ]),
  group("The text's spacing between letters: initial unsets it, so the text keeps its surroundings'", [
    { name: "--editor-letter-spacing", value: "normal" },
    { name: "--editor-block-gap", value: "0.125rem" },
  ]),
  group(
    "Around a line block's text (a paragraph, a heading, a to-do) at the top level: above and below it, and at its " +
      "sides. A box (code, a quote, a callout, a divider, a picture, an embed) keeps them outside its edges, so they " +
      "line up with the text around it; a list only before its markers, so its lines run to the column's end; and a " +
      "table takes neither. Unset, with a fallback: --editor-box-margin-inline, a box's room at its sides (to the " +
      "text's; 0px sets boxes at the column's edges)",
    [
      { name: "--editor-block-padding-block", value: "0px" },
      { name: "--editor-block-padding-inline", value: "0px" },
      { name: "--editor-box-margin-inline", fallback: "--editor-block-padding-inline" },
    ],
  ),
  group("Headings' sizes. Unset, with a fallback: --editor-h1-line-height", [
    { name: "--editor-h1-size", value: "1.875em" },
    { name: "--editor-h2-size", value: "1.5em" },
    { name: "--editor-h3-size", value: "1.25em" },
    { name: "--editor-h4-size", value: "1.125em" },
    { name: "--editor-h5-size", value: "1em" },
    { name: "--editor-h6-size", value: "0.875em" },
    { name: "--editor-heading-weight", value: "600" },
    { name: "--editor-heading-line-height", value: "1.25" },
    { name: "--editor-h1-line-height", fallback: "--editor-heading-line-height" },
  ]),
  group(
    "The room above a heading, outside it, in its own size. Unset, with fallbacks: a top-level heading's room above " +
      "its text, --editor-h1-padding-start to -h6- (to --editor-block-padding-block), and " +
      "--editor-heading-letter-spacing (to the text's, inherited)",
    [
      { name: "--editor-h1-margin-start", value: "1.4em" },
      { name: "--editor-h2-margin-start", value: "1.2em" },
      { name: "--editor-h3-margin-start", value: "1em" },
      { name: "--editor-h4-margin-start", value: "1em" },
      { name: "--editor-h5-margin-start", value: "1em" },
      { name: "--editor-h6-margin-start", value: "1em" },
      { name: "--editor-radius", value: "6px" },
      { name: "--editor-h1-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-heading-letter-spacing" },
    ],
  ),
  group("The gap cursor, between blocks that hold no text. Unset, with a fallback: --editor-gap-cursor-color, to the text's color", [
    { name: "--editor-gap-cursor-width", value: "20px" },
    { name: "--editor-gap-cursor-thickness", value: "1px" },
    { name: "--editor-gap-cursor-color" },
  ]),
  group("Where a drag will drop: a line between blocks, and the drop cursor in text. Unset, with a fallback: --editor-drop-indicator-color", [
    { name: "--editor-drop-indicator-width", value: "3px" },
    { name: "--editor-drop-indicator-radius", value: "9999px" },
    { name: "--editor-drop-indicator-color", fallback: "--editor-accent" },
  ]),
  group("Equations, from @editor-components/math", [
    { name: "--editor-math-inline-radius", value: "4px" },
    { name: "--editor-math-block-radius", value: "10px" },
    { name: "--editor-math-selected-background", value: "light-dark(rgb(35 131 226 / 0.14), rgb(35 56 80))" },
    { name: "--editor-math-placeholder-background", value: "light-dark(rgb(135 131 120 / 0.15), rgb(56 56 54))" },
    { name: "--editor-math-placeholder-foreground", value: "light-dark(rgb(120 119 116), rgb(173 169 163))" },
    { name: "--editor-math-invalid-background", value: "light-dark(rgb(253 235 236), rgb(80 44 41))" },
    { name: "--editor-math-invalid-foreground", value: "light-dark(rgb(212 76 71), rgb(229 100 88))" },
  ]),
  group("Unset, with a fallback: --editor-math-hover-background", [{ name: "--editor-math-hover-background", fallback: "--editor-code-background" }]),
  group(
    "Lists, nested or flat: how far in each level's text is, and each level's marker, as a counter style (disc, " +
      "circle, square; decimal, lower-alpha, lower-roman). A bullet's level counts the bullets it is under, a " +
      "number's the numbered items. Unset, with fallbacks: the room between items, --editor-list-item-gap, and the " +
      "fourth to sixth levels, --editor-list-bullet-4 to -6 and --editor-list-number-4 to -6 (to the first three " +
      "again)",
    [
      { name: "--editor-list-indent", value: "1.6em" },
      { name: "--editor-list-bullet-1", value: "disc" },
      { name: "--editor-list-bullet-2", value: "circle" },
      { name: "--editor-list-bullet-3", value: "square" },
      { name: "--editor-list-number-1", value: "decimal" },
      { name: "--editor-list-number-2", value: "lower-alpha" },
      { name: "--editor-list-number-3", value: "lower-roman" },
      { name: "--editor-list-number-variant", value: "normal" },
      { name: "--editor-list-bullet-4", fallback: "--editor-list-bullet-1" },
      { name: "--editor-list-bullet-5", fallback: "--editor-list-bullet-2" },
      { name: "--editor-list-bullet-6", fallback: "--editor-list-bullet-3" },
      { name: "--editor-list-item-gap", fallback: "--editor-block-gap" },
      { name: "--editor-list-number-4", fallback: "--editor-list-number-1" },
      { name: "--editor-list-number-5", fallback: "--editor-list-number-2" },
      { name: "--editor-list-number-6", fallback: "--editor-list-number-3" },
    ],
  ),
  group(
    "Above and below each line of a list item, its marker's too; and the room a run of lists and to-dos adds at its " + "ends, past its first and last lines'.",
    [
      { name: "--editor-list-item-padding-block", value: "0px" },
      { name: "--editor-list-run-padding", value: "0px" },
    ],
  ),
  group(
    "Markers in a box this wide, where --editor-list-markers is `boxed`: each (a to-do's box too) centered in it, " +
      "--editor-block-padding-inline in from the list's edge. Unset, with fallbacks: --editor-list-markers, the " +
      "browser's own markers; bullets in --editor-list-bullet-font (the text's), moved --editor-list-bullet-offset-y " +
      "(0px) down.",
    [
      { name: "--editor-list-marker-width", value: "24px" },
      { name: "--editor-list-bullet-font" },
      { name: "--editor-list-bullet-offset-y" },
      { name: "--editor-list-markers" },
    ],
  ),
  group(
    "To-dos: the box's size, border and corners, and the room between it and the text; then the check on a checked " +
      "box, its color, the glyph's size in the box, and its display (none draws no check). Unset, with fallbacks: a " +
      "checked box's fill and border, --editor-checklist-checked-background, the glyph, " +
      "--editor-checklist-check-image (a mask: @editor-components/extensions/styles.css's tick), and a to-do's room " +
      "above and below at the top level, --editor-checklist-padding-block",
    [
      { name: "--editor-checklist-size", value: "1em" },
      { name: "--editor-checklist-border-width", value: "1.5px" },
      { name: "--editor-checklist-border", value: "currentColor" },
      { name: "--editor-checklist-radius", value: "0.2em" },
      { name: "--editor-checklist-gap", value: "0.5rem" },
      { name: "--editor-checklist-check-image" },
      { name: "--editor-checklist-check-position" },
      { name: "--editor-checklist-checked-background", fallback: "--editor-accent" },
      { name: "--editor-checklist-checked-decoration" },
      { name: "--editor-checklist-checked-foreground", fallback: "--editor-muted" },
      { name: "--editor-checklist-checked-opacity" },
      { name: "--editor-checklist-padding-block", fallback: "--editor-block-padding-block" },
    ],
  ),
  group("How far the box is moved down from the middle of the text's first line", [
    { name: "--editor-checklist-offset-y", value: "0.05em" },
    { name: "--editor-checklist-check", value: "#fff" },
    { name: "--editor-checklist-check-size", value: "100%" },
    { name: "--editor-checklist-check-display", value: "block" },
  ]),
  group(
    "Toggles: the arrow before a toggle's first line, and the line in an empty one; and how much further in than " +
      "its heading's text a toggle heading's blocks sit",
    [
      { name: "--editor-toggle-indent", value: "1.6em" },
      { name: "--editor-toggle-heading-indent", value: "0px" },
      { name: "--editor-toggle-size", value: "1.25rem" },
      { name: "--editor-toggle-icon-size", value: "0.75rem" },
      { name: "--editor-toggle-gap", value: "0.125rem" },
    ],
  ),
  group("How far the arrow is moved down from the middle of the summary's first line", [
    { name: "--editor-toggle-offset-y", value: "0px" },
    { name: "--editor-toggle-radius", value: "4px" },
    { name: "--editor-toggle-foreground", value: "currentColor" },
    { name: "--editor-toggle-hover-background", value: "light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.08))" },
    { name: "--editor-toggle-hover-duration", value: "20ms" },
    { name: "--editor-toggle-duration", value: "150ms" },
    { name: "--editor-toggle-easing", value: "cubic-bezier(0.23, 1, 0.32, 1)" },
    { name: "--editor-toggle-placeholder-padding", value: "0.125rem" },
  ]),
  group(
    "Unset, with a fallback: --editor-toggle-list-gap, the room between a toggle list's arrow and its text " + "(--editor-toggle-gap, as a toggle heading's)",
    [{ name: "--editor-toggle-list-gap", fallback: "--editor-toggle-gap" }],
  ),
  group(
    "Unset, with a fallback: --editor-toggle-body-padding-block, above and below each line inside an open toggle, " +
      "under its summary (--editor-list-item-padding-block, as an item's lines)",
    [{ name: "--editor-toggle-body-padding-block", fallback: "--editor-list-item-padding-block" }],
  ),
  group(
    "Unset, with a fallback: --editor-toggle-body-offset, how much further an open toggle's body starts from its " +
      "summary than their lines' padding sets, negative to bring it closer (0px)",
    [{ name: "--editor-toggle-body-offset" }],
  ),
  group("Unset, with a fallback: --editor-toggle-empty-foreground, the arrow of a toggle with nothing inside (--editor-toggle-foreground)", [
    { name: "--editor-toggle-empty-foreground", fallback: "--editor-toggle-foreground" },
  ]),
  group("Unset, with a fallback: --editor-toggle-placeholder, what an empty open toggle says, as a CSS string", [
    { name: "--editor-toggle-placeholder" },
    { name: "--editor-toggle-placeholder-padding-inline" },
  ]),
  group("Media blocks (images, videos, embeds), from @editor-components/media", [
    { name: "--editor-media-radius", value: "2px" },
    { name: "--editor-media-background", value: "light-dark(rgb(55 53 47 / 0.04), rgb(255 255 255 / 0.03))" },
    { name: "--editor-media-selected-overlay", value: "rgb(35 131 226 / 0.14)" },
    { name: "--editor-media-placeholder-radius", value: "10px" },
    { name: "--editor-media-placeholder-background", value: "light-dark(rgb(135 131 120 / 0.08), rgb(252 252 252 / 0.03))" },
    { name: "--editor-media-placeholder-hover-background", value: "light-dark(rgb(135 131 120 / 0.15), rgb(252 252 252 / 0.06))" },
    { name: "--editor-media-placeholder-foreground", value: "light-dark(rgb(120 119 116), rgb(173 169 163))" },
    { name: "--editor-media-handle-background", value: "rgb(15 15 15 / 0.6)" },
    { name: "--editor-media-handle-border", value: "rgb(255 255 255 / 0.9)" },
    { name: "--editor-media-caption-foreground", value: "light-dark(rgb(120 119 116), rgb(173 169 163))" },
    { name: "--editor-media-caption-size", value: "0.875em" },
  ]),
  group("Unset, with a fallback: --editor-media-placeholder-icon, the empty block's icon (to its foreground)", [{ name: "--editor-media-placeholder-icon" }]),
  group("An image whose source didn't load: the panel in its place, its words, and its height without a known shape", [
    { name: "--editor-media-error-background", value: "light-dark(rgb(55 53 47 / 0.04), rgb(255 255 255 / 0.03))" },
    { name: "--editor-media-error-foreground", value: "light-dark(rgb(120 119 116), rgb(173 169 163))" },
    { name: "--editor-media-error-min-height", value: "10rem" },
  ]),
  group(
    "Unset, with fallbacks: --editor-media-error-icon, its icon (to its words' color); " +
      "--editor-media-error-source-foreground, the host (to its words' color)",
    [{ name: "--editor-media-error-icon" }, { name: "--editor-media-error-source-foreground" }],
  ),
  group("The picker under an empty block: its tabs, the panel under them, a link field and the buttons", [
    { name: "--editor-media-picker-padding", value: "0.5rem" },
    { name: "--editor-media-picker-gap", value: "0.5rem" },
    { name: "--editor-media-tabs-height", value: "2.5rem" },
    { name: "--editor-media-tabs-padding-x", value: "0.5rem" },
    { name: "--editor-media-tabs-gap", value: "0.25rem" },
    { name: "--editor-media-tab-height", value: "1.75rem" },
    { name: "--editor-media-tab-padding-x", value: "0.5rem" },
  ]),
  group("How far the active tab's underline is in from its sides", [
    { name: "--editor-media-tab-indicator-inset", value: "0px" },
    { name: "--editor-media-field-height", value: "1.75rem" },
    { name: "--editor-media-field-padding-x", value: "0.375rem" },
    { name: "--editor-media-upload-height", value: "2rem" },
    { name: "--editor-media-upload-margin", value: "0px" },
    { name: "--editor-media-primary-width", value: "100%" },
    { name: "--editor-media-primary-foreground", value: "#fff" },
    { name: "--editor-media-field-focus-shadow" },
    { name: "--editor-media-field-placeholder", fallback: "--editor-menu-muted" },
    { name: "--editor-media-field-shadow" },
    { name: "--editor-media-primary-hover-background" },
  ]),
  group(
    "Unset, with fallbacks: --editor-media-tabs-border (the rule under the tabs) and --editor-media-upload-border, " +
      "--editor-media-tab-foreground and --editor-media-hint-foreground, --editor-media-button-radius, " +
      "--editor-media-field-background (the menu's highlight at 40%), -shadow (a 1px ring in --editor-menu-border), " +
      "-focus-shadow (a 1px ring in --editor-accent) and -placeholder (to --editor-menu-muted), " +
      "--editor-media-primary-background and -hover-background (it, 12% darker)",
    [
      { name: "--editor-media-button-radius", fallback: "--editor-menu-item-radius" },
      { name: "--editor-media-field-background" },
      { name: "--editor-media-hint-foreground", fallback: "--editor-menu-muted" },
      { name: "--editor-media-primary-background", fallback: "--editor-accent" },
      { name: "--editor-media-tab-foreground", fallback: "--editor-menu-muted" },
      { name: "--editor-media-tabs-border", fallback: "--editor-menu-border" },
      { name: "--editor-media-upload-border", fallback: "--editor-menu-border" },
    ],
  ),
  group("Files, from @editor-components/media: a row with the file's icon, name and size, and its upload", [
    { name: "--editor-file-padding", value: "6px" },
    { name: "--editor-file-row-height", value: "28px" },
    { name: "--editor-file-radius", value: "4px" },
    { name: "--editor-file-hover-background", value: "light-dark(rgb(55 53 47 / 0.06), rgb(255 255 255 / 0.055))" },
    { name: "--editor-file-icon-size", value: "22px" },
    { name: "--editor-file-gap", value: "3px" },
    { name: "--editor-file-size-foreground", value: "light-dark(rgb(120 119 116), rgb(173 169 163))" },
    { name: "--editor-file-size-font-size", value: "12px" },
    { name: "--editor-file-error-foreground", value: "light-dark(rgb(205 60 58), rgb(230 91 85))" },
    { name: "--editor-file-progress-track", value: "light-dark(rgb(55 53 47 / 0.09), rgb(255 255 255 / 0.09))" },
  ]),
  group("Unset, with fallbacks: --editor-file-progress-fill and --editor-file-icon, the row's icon (to its text's color)", [
    { name: "--editor-file-icon" },
    { name: "--editor-file-progress-fill", fallback: "--editor-accent" },
  ]),
  group(
    "Embeds, from @editor-components/embed. Unset, with a fallback: --editor-embed-background, under the frame " +
      "until its page paints (to --editor-media-background)",
    [{ name: "--editor-embed-background", fallback: "--editor-media-background" }],
  ),
  group(
    "Bookmarks, from @editor-components/embed. Unset, with a fallback: --editor-bookmark-loading-foreground, the " +
      "title while fetchBookmark looks it up (to --editor-muted)",
    [
      { name: "--editor-bookmark-border", value: "light-dark(rgb(55 53 47 / 0.16), rgb(255 255 235 / 0.1))" },
      { name: "--editor-bookmark-radius", value: "10px" },
      { name: "--editor-bookmark-hover-background", value: "light-dark(rgb(55 53 47 / 0.03), rgb(255 255 255 / 0.03))" },
      { name: "--editor-bookmark-loading-foreground", fallback: "--editor-muted" },
    ],
  ),
  group(
    "A page's grid, from @editor-components/page: the text column and the gutters at the page's edges. The text " +
      'column is the whole element until a style sets them. Unset, with a fallback: how wide a "wide" block is, ' +
      "--editor-page-wide-width (to the text column)",
    [
      { name: "--editor-page-content-width", value: "100%" },
      { name: "--editor-page-gutter", value: "0px" },
      { name: "--editor-page-wide-width", fallback: "--editor-page-content-width" },
    ],
  ),
  group("The room between a page's blocks: its --editor-block-gap", [{ name: "--editor-page-block-gap", value: "0.375rem" }]),
  group(
    "A page's settings and header, from @editor-components/page: the serif typeface, small text's size, the title, " +
      "the cover's height, the icon's size, and without a cover, the room above the header's buttons. Unset, with " +
      "fallbacks: the mono typeface, --editor-page-font-mono, how far the icon sits over a cover, " +
      "--editor-page-icon-overlap (54% of its size), and the room above an icon without one, " +
      "--editor-page-icon-padding (to the buttons')",
    [
      { name: "--editor-page-font-serif", value: "ui-serif, Georgia, Cambria, serif" },
      { name: "--editor-page-small-font-size", value: "0.875rem" },
      { name: "--editor-page-title-size", value: "2.5rem" },
      { name: "--editor-page-title-weight", value: "700" },
      { name: "--editor-page-cover-height", value: "30vh" },
      { name: "--editor-page-icon-size", value: "78px" },
      { name: "--editor-page-header-padding", value: "80px" },
      { name: "--editor-page-font-mono", fallback: "--editor-font-mono" },
      { name: "--editor-page-icon-inset" },
      { name: "--editor-page-icon-overlap" },
      { name: "--editor-page-icon-padding", fallback: "--editor-page-header-padding" },
    ],
  ),
  group(
    "Tables (base.css draws prosemirror-tables' nodes; @editor-components/table adds the rest): as wide as the text " +
      "(each column at least its width), and on a page, in the text column; a style lets them reach the page's edges " +
      "with the breakout lines and insets",
    [
      { name: "--editor-table-width", value: "100%" },
      { name: "--editor-table-column-width", value: "100px" },
      { name: "--editor-table-cell-padding", value: "0.25rem 0.5rem" },
      { name: "--editor-table-resize-width", value: "2px" },
      { name: "--editor-table-scrollbar-color", value: "auto" },
      { name: "--editor-table-breakout-start", value: "content-start" },
      { name: "--editor-table-breakout-end", value: "content-end" },
      { name: "--editor-table-breakout-inset-start", value: "0px" },
      { name: "--editor-table-breakout-inset-end", value: "0px" },
    ],
  ),
  group("Unset, with a fallback: --editor-table-resize-color", [
    { name: "--editor-table-breakout-page-inset" },
    { name: "--editor-table-resize-color", fallback: "--editor-accent" },
  ]),
  group(
    "Header cells, and the header row while it stays in view over a long table; opaque, as rows pass under it. " +
      "Unset, with a fallback: the line under it then, --editor-table-header-stuck-shadow (a 1px rule in " +
      "--editor-border). Selected cells: unset, with a fallback, --editor-table-selection; around the selected range, " +
      "--editor-table-selection-outline (to transparent), --editor-table-selection-outline-width (to 2px)",
    [
      { name: "--editor-table-header-background", value: "light-dark(#fafafa, #1f1f1f)" },
      { name: "--editor-table-header-foreground", value: "inherit" },
      { name: "--editor-table-header-font-weight", value: "600" },
      { name: "--editor-table-header-offset" },
      { name: "--editor-table-header-stuck-shadow" },
      { name: "--editor-table-selection", fallback: "--editor-block-selection" },
      { name: "--editor-table-selection-outline" },
      { name: "--editor-table-selection-outline-width" },
    ],
  ),
  group("How far below the top of the scrolling box a header row stays: room for an app's own bar", [{ name: "--editor-table-sticky-top", value: "0px" }]),
  group("Columns, from @editor-components/columns", [
    { name: "--editor-column-gap", value: "46px" },
    { name: "--editor-column-padding-block", value: "12px" },
    { name: "--editor-column-resize-width", value: "4px" },
    { name: "--editor-column-resize-color", value: "light-dark(rgb(28 19 1 / 0.11), rgb(255 255 235 / 0.1))" },
    { name: "--editor-column-drop-width", value: "2px" },
  ]),
  group("Unset, with a fallback: --editor-column-drop-color", [{ name: "--editor-column-drop-color", fallback: "--editor-accent" }]),
  group("A table of contents and the page outline, from @editor-components/toc", [
    { name: "--editor-toc-font-size", value: "0.875em" },
    { name: "--editor-toc-indent", value: "1.5rem" },
    { name: "--editor-toc-underline", value: "light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.12))" },
    { name: "--editor-toc-target-background", value: "light-dark(rgb(35 131 226 / 0.14), rgb(35 131 226 / 0.2))" },
    { name: "--editor-heading-scroll-margin", value: "4rem" },
    { name: "--editor-outline-line-glow", value: "none" },
    { name: "--editor-outline-line-active", fallback: "--editor-foreground" },
  ]),
  group(
    "Unset, with fallbacks: --editor-toc-foreground and -hover (to --editor-menu-highlight); --editor-outline-line " +
      "(to --editor-placeholder, then --editor-muted), -line-active (to --editor-foreground), -background, -shadow " +
      "and -radius (to the menu's), -foreground (to --editor-muted), -hover-foreground (to --editor-foreground) and " +
      "-active-foreground (to --editor-accent)",
    [
      { name: "--editor-outline-line", fallback: "--editor-placeholder" },
      { name: "--editor-toc-foreground", fallback: "--editor-muted" },
    ],
  ),
  group("A text background's corners (`defineColor`). Its colors are the app's palette: --editor-color-<name> and --editor-background-<name>", [
    { name: "--editor-highlight-radius", value: "3px" },
  ]),
  group("A block colored whole (`defineColor({ blocks })`): its background's corners", [{ name: "--editor-block-background-radius", value: "6px" }]),
  group(
    "Selected text while focus is in a popover or menu. Unset, with a fallback: selected text while the editor has " +
      "focus, --editor-selection-background (the page's own ::selection, or the browser's)",
    [{ name: "--editor-inactive-selection", value: "light-dark(rgb(35 131 226 / 0.18), rgb(35 131 226 / 0.35))" }, { name: "--editor-selection-background" }],
  ),
  group("Blocks selected as blocks (`defineBlockSelection`), and the box dragged from the margin to select them", [
    { name: "--editor-block-selection", value: "rgb(35 131 226 / 0.14)" },
    { name: "--editor-block-selection-radius", value: "4px" },
  ]),
  group(
    "How far inside each selected block its tint stops, so selected blocks keep gaps between them. The gap is " +
      "painted in --editor-block-selection-gap-color, the page's background: unset, with a fallback, transparent",
    [
      { name: "--editor-block-selection-inset", value: "0px" },
      { name: "--editor-block-selection-band", value: "rgb(35 131 226 / 0.1)" },
      { name: "--editor-block-selection-gap-color" },
    ],
  ),
  group(
    "Unset, with fallbacks: --editor-block-selection-outset, how far past each side of a selected block its tint " +
      "reaches (0px), and --editor-block-selection-clip, a clip-path that trims the tint and the block (none): " +
      "`inset(2px -4px round 4px)` with a 4px outset is a tint 4px wider than its block on each side, stopping 2px " +
      "inside it above and below, so selected blocks keep gaps between them",
    [{ name: "--editor-block-selection-band-radius" }, { name: "--editor-block-selection-clip" }, { name: "--editor-block-selection-outset" }],
  ),
  group("Blocks other than the one being written in, in focus mode (`defineFocusMode`)", [{ name: "--editor-focus-mode-opacity", value: "0.3" }]),
  group(
    "Spaces, line breaks and paragraph ends shown by `defineInvisibleCharacters`. Unset, with a fallback: " +
      "--editor-invisible-characters-color (to --editor-placeholder, then --editor-muted)",
    [{ name: "--editor-invisible-characters-color", fallback: "--editor-placeholder" }],
  ),
  group("The delimiters `defineMarkdownMarks` shows around marked text. Unset, with a fallback: --editor-markdown-marks-color", [
    { name: "--editor-markdown-marks-color", fallback: "--editor-muted" },
  ]),
  group(
    "Other people's cursors (@editor-components/collaboration): each is in its person's color, " +
      "--editor-collab-color; their caret's line, the name above it, which fades after they stop moving and shows on " +
      "hover, and how much of the color tints their selection",
    [
      { name: "--editor-collab-caret-width", value: "2px" },
      { name: "--editor-collab-label-foreground", value: "#ffffff" },
      { name: "--editor-collab-label-font-size", value: "11px" },
      { name: "--editor-collab-label-font-weight", value: "500" },
      { name: "--editor-collab-label-line-height", value: "16px" },
      { name: "--editor-collab-label-padding", value: "0 4px" },
      { name: "--editor-collab-label-radius", value: "3px 3px 3px 0" },
      { name: "--editor-collab-label-transition", value: "opacity 150ms ease" },
      { name: "--editor-collab-selection-mix", value: "25%" },
      { name: "--editor-collab-color" },
    ],
  ),
  group("Menus: `/`, `@`, the bubble toolbar", [
    { name: "--editor-menu-background", value: "light-dark(#ffffff, #171717)" },
    { name: "--editor-menu-foreground", value: "light-dark(#171717, #fafafa)" },
    { name: "--editor-menu-muted", value: "light-dark(#737373, #a3a3a3)" },
    { name: "--editor-menu-border", value: "light-dark(#e5e5e5, #2e2e2e)" },
    { name: "--editor-menu-highlight", value: "light-dark(#f5f5f5, #2a2a2a)" },
    { name: "--editor-menu-highlight-foreground", value: "currentColor" },
    { name: "--editor-menu-radius", value: "10px" },
    { name: "--editor-menu-item-radius", value: "6px" },
    { name: "--editor-menu-shadow", value: "var(--shadow-md, 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1))" },
  ]),
  group(
    "Unset unless a style sets them, each falling back where it is used (a default here would be this root's value, " +
      "not a style's): the pointer's highlight, --editor-menu-hover and --editor-menu-hover-foreground, to the keys' " +
      "(--editor-menu-highlight, -foreground); and the keys' row's ring, --editor-menu-highlight-ring, a box-shadow " +
      "(none).",
    [
      { name: "--editor-menu-highlight-ring", fallback: "--editor-menu-focus-ring" },
      { name: "--editor-menu-hover", fallback: "--editor-menu-highlight" },
      { name: "--editor-menu-hover-foreground", fallback: "--editor-menu-highlight-foreground" },
    ],
  ),
  group("Around a menu's rows: above and below, and at the sides", [
    { name: "--editor-menu-padding-block", value: "0.25rem" },
    { name: "--editor-menu-padding-inline", value: "0.25rem" },
    { name: "--editor-menu-width", value: "20rem" },
  ]),
  group("From a trigger's chip to its menu, and the menu's edge from the chip's (negative: further left).", [
    { name: "--editor-menu-trigger-gap", value: "4px" },
    { name: "--editor-menu-trigger-shift", value: "0px" },
    { name: "--editor-menu-font-size", value: "0.875rem" },
    { name: "--editor-menu-font-weight", value: "400" },
  ]),
  group("An option's line height: with the row's 4px padding, a 28px row. `initial` leaves it the menu's own", [
    { name: "--editor-menu-line-height", value: "1.25rem" },
    { name: "--editor-menu-border-width", value: "1px" },
    { name: "--editor-menu-icon-size", value: "2.5rem" },
    { name: "--editor-menu-icon-background", value: "light-dark(#ffffff, #171717)" },
    { name: "--editor-menu-icon-border", value: "light-dark(#e5e5e5, #2e2e2e)" },
    { name: "--editor-menu-icon-highlight-foreground" },
  ]),
  group(
    "How a menu opens: a fade from --editor-menu-scale, over --editor-menu-duration; and how long it takes to go " +
      "(0ms: at once). Menus a key or a click opens and the `/`, `@` and `:` lists alike.",
    [
      { name: "--editor-menu-duration", value: "100ms" },
      { name: "--editor-menu-easing", value: "ease-out" },
      { name: "--editor-menu-scale", value: "0.95" },
      { name: "--editor-menu-exit-duration", value: "100ms" },
      { name: "--editor-menu-icon-radius", value: "6px" },
    ],
  ),
  group(
    "Unset, with fallbacks: a long menu's edges fade where there is more to scroll by --editor-menu-scroll-fade " +
      "(the fade's length; none when unset), -mode (`edge`, growing over the first length of scroll from each end, or " +
      "`progress`, trading off along the whole scroll) and -curve (`linear` or `ease`)",
    [{ name: "--editor-menu-scroll-fade" }, { name: "--editor-menu-scroll-fade-curve" }, { name: "--editor-menu-scroll-fade-mode" }],
  ),
  group("Unset, with a fallback: --editor-menu-origin, where a menu grows from (to the side it opens from); `center` grows it from its middle", [
    { name: "--editor-menu-origin" },
  ]),
  group("An option's row", [
    { name: "--editor-menu-item-height", value: "1.75rem" },
    { name: "--editor-menu-item-padding-x", value: "0.5rem" },
    { name: "--editor-menu-item-gap", value: "0.5rem" },
    { name: "--editor-menu-avatar-size", value: "1.25rem" },
    { name: "--editor-menu-emoji-size", value: "1.15rem" },
    { name: "--editor-menu-emoji-width", value: "18rem" },
    { name: "--editor-menu-emoji-max-height", value: "18rem" },
    { name: "--editor-menu-item-padding-y" },
  ]),
  group("A grid of emoji's cell, and the emoji in it", [
    { name: "--editor-menu-emoji-cell-size", value: "2.25rem" },
    { name: "--editor-menu-emoji-cell-glyph-size", value: "1.5rem" },
    { name: "--editor-menu-icon-glyph-size", value: "1.1rem" },
  ]),
  group("Unset, with fallbacks: a menu item's icon box, --editor-menu-item-icon-size (to the glyph size), and its " + "color, --editor-menu-icon-foreground", [
    { name: "--editor-menu-icon-foreground", fallback: "--editor-menu-muted" },
    { name: "--editor-menu-item-icon-size", fallback: "--editor-menu-icon-glyph-size" },
  ]),
  group("Between an item's label and its description, after a space", [{ name: "--editor-menu-description-gap", value: "0.25rem" }]),
  group('A group\'s label ("Basic blocks") and the line between groups', [
    { name: "--editor-menu-group-label-display", value: "block" },
    { name: "--editor-menu-group-label-size", value: "0.75rem" },
    { name: "--editor-menu-group-label-weight", value: "500" },
    { name: "--editor-menu-separator-margin", value: "0.25rem" },
    { name: "--editor-menu-shortcut-size", value: "0.75rem" },
    { name: "--editor-menu-shortcut-weight", value: "400" },
    { name: "--editor-menu-shortcut-gap", value: "0px" },
    { name: "--editor-menu-shortcut-tracking", value: "0.1em" },
    { name: "--editor-menu-group-label-background" },
    { name: "--editor-menu-group-label-color", fallback: "--editor-menu-muted" },
    { name: "--editor-menu-group-label-line-height" },
    { name: "--editor-menu-group-label-position" },
    { name: "--editor-menu-separator-margin-after", fallback: "--editor-menu-separator-margin" },
  ]),
  group("Unset, with fallbacks: --editor-menu-separator-color (to the border) and --editor-menu-separator-height (to the border's width)", [
    { name: "--editor-menu-separator-color", fallback: "--editor-menu-border" },
    { name: "--editor-menu-separator-height", fallback: "--editor-menu-border-width" },
  ]),
  group("Unset, with a fallback: --editor-menu-shortcut-color, a shortcut's and a typed Markdown's (to --editor-menu-muted)", [
    { name: "--editor-menu-shortcut-color", fallback: "--editor-menu-muted" },
  ]),
  group("The letters a result matched. Unset, with a fallback: the muted text of a highlighted option, --editor-menu-highlight-muted", [
    { name: "--editor-menu-match-color", value: "inherit" },
    { name: "--editor-menu-match-weight", value: "inherit" },
    { name: "--editor-menu-match-background", value: "transparent" },
    { name: "--editor-menu-highlight-muted", fallback: "--editor-menu-muted" },
  ]),
  group('"Enter" on the highlighted option. Unset, with a fallback: --editor-menu-enter-foreground', [
    { name: "--editor-menu-enter-display", value: "none" },
    { name: "--editor-menu-enter-background", value: "light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.08))" },
    { name: "--editor-menu-enter-foreground", fallback: "--editor-menu-muted" },
  ]),
  group("What a menu item shows besides its label: a style turns these on and off", [
    { name: "--editor-menu-description-display", value: "block" },
    { name: "--editor-menu-shortcut-display", value: "none" },
  ]),
  group("The Markdown a `/` menu's block is typed as (`##`, `-`), shown to teach it", [
    { name: "--editor-menu-markdown-display", value: "block" },
    { name: "--editor-menu-separator-display", value: "block" },
  ]),
  group("Between a menu's rows", [{ name: "--editor-menu-item-spacing", value: "0px" }]),
  group(
    "Unset, with fallbacks, in autocomplete menus: --editor-menu-max-height (22rem; 18rem in MentionMenu), " +
      "--editor-menu-group-label-padding and -color, --editor-menu-separator-inset and -margin-after, " +
      '--editor-menu-detail-size, --editor-menu-badge-* (a "New" pill), --editor-menu-skeleton and -skeleton-height ' +
      "(rows while a source searches), and --editor-menu-preview-* (display none: the card beside the highlighted " +
      "row, where a style shows one)",
    [
      { name: "--editor-menu-detail-size" },
      { name: "--editor-menu-group-label-padding", fallback: "--editor-menu-group-label-padding-top" },
      { name: "--editor-menu-group-label-padding-top" },
      { name: "--editor-menu-max-height" },
      { name: "--editor-menu-separator-inset" },
      { name: "--editor-menu-skeleton" },
      { name: "--editor-menu-skeleton-height" },
    ],
  ),
  group(
    "The `/`, `@` or `:` being typed while its menu is open, and the hint after a lone one, drawn as one chip: its " +
      "fill, how far it reaches past the text, and its corners. Unset, with a fallback: the hint's color, " +
      "--editor-autocomplete-placeholder-color (the text's)",
    [
      { name: "--editor-autocomplete-query-background", value: "transparent" },
      { name: "--editor-autocomplete-query-padding", value: "0px" },
      { name: "--editor-autocomplete-query-radius", value: "0px" },
      { name: "--editor-autocomplete-placeholder-color" },
      { name: "--editor-autocomplete-query-margin-inline" },
    ],
  ),
  group("A code block's language menu", [
    { name: "--editor-language-menu-width", value: "12rem" },
    { name: "--editor-language-menu-offset", value: "4px" },
    { name: "--editor-language-search-height", value: "1.75rem" },
    { name: "--editor-language-search-padding-x", value: "0.5rem" },
    { name: "--editor-language-search-focus-shadow", value: "none" },
    { name: "--editor-language-search" },
    { name: "--editor-language-search-background" },
    { name: "--editor-language-search-font-size", fallback: "--editor-menu-font-size" },
    { name: "--editor-language-search-placeholder", fallback: "--editor-menu-muted" },
    { name: "--editor-language-search-radius", fallback: "--editor-menu-item-radius" },
  ]),
  group(
    "Unset, with fallbacks: the search field's --editor-language-search-margin (the menu's padding but below), " +
      "-radius (to --editor-menu-item-radius), -background (--editor-menu-highlight at 40%), -font-size (to " +
      "--editor-menu-font-size) and -placeholder (to --editor-menu-muted), --editor-language-menu-max-height (15rem), " +
      "--editor-language-item-height and -item-padding-x (to the menus' --editor-menu-item-height and -padding-x), " +
      "and --editor-language-check-size (1rem)",
    [{ name: "--editor-language-search-margin", fallback: "--editor-menu-padding-block" }],
  ),
  group(
    "The link popover under a link: its width, and its field. Unset, with fallbacks: --editor-link-popover-align " +
      "(start; center or end), -offset (6px, its gap to the link) and -padding (to --editor-toolbar-padding), and " +
      "--editor-link-input-radius",
    [
      { name: "--editor-link-popover-width", value: "22rem" },
      { name: "--editor-link-input-radius", fallback: "--editor-toolbar-button-radius" },
      { name: "--editor-link-popover-align" },
      { name: "--editor-link-popover-offset" },
      { name: "--editor-link-popover-padding", fallback: "--editor-toolbar-padding" },
      { name: "--editor-toolbar-padding", fallback: "--editor-menu-padding-block" },
    ],
  ),
  group(
    "The card under a link or mention the pointer rests on. Unset, with fallbacks: --editor-link-preview-width " +
      "(20rem; max-content to fit what it holds), -padding (0.75rem), -font-size (0.875rem), -line-height (1.25rem), " +
      "-radius (to --editor-menu-radius) and -muted, the address's color (to --editor-menu-muted)",
    [
      { name: "--editor-link-input-background", value: "transparent" },
      { name: "--editor-link-input-focus-shadow", value: "none" },
      { name: "--editor-link-preview-width" },
    ],
  ),
  group(
    "The block menu: its width. Unset, with fallbacks: its search field's --editor-block-menu-search-margin (the " +
      "menu's block padding below; drawn with the --editor-language-search-* tokens), and its footer's " +
      "--editor-block-menu-footer-padding (0.25rem by --editor-menu-item-padding-x)",
    [{ name: "--editor-block-menu-width", value: "auto" }, { name: "--editor-block-menu-footer-padding" }, { name: "--editor-block-menu-search-margin" }],
  ),
  group("Its options' icons", [{ name: "--editor-block-menu-icon-size", value: "1rem" }]),
  group("An on/off switch at a menu item's end: Wrap code. Unset, with fallbacks: --editor-switch-background and " + "--editor-switch-checked-background", [
    { name: "--editor-switch-width", value: "1.875rem" },
    { name: "--editor-switch-height", value: "1.125rem" },
    { name: "--editor-switch-padding", value: "2px" },
    { name: "--editor-switch-thumb", value: "#fff" },
    { name: "--editor-language-item-height", value: "1.75rem" },
    { name: "--editor-language-item-padding-x", value: "0.5rem" },
    { name: "--editor-language-check-size", value: "1rem" },
    { name: "--editor-switch-background", fallback: "--editor-border" },
    { name: "--editor-switch-checked-background", fallback: "--editor-accent" },
  ]),
  group(
    "Unset, with fallbacks: the block handle's --editor-handle-height (1.5rem), -add-width and -drag-width " +
      "(1.25rem), -icon-size (1rem) or -add-icon-size and -drag-icon-size for each, -radius (to " +
      "--editor-toolbar-button-radius), -foreground (to --editor-muted) and -offset (4px, its gap to the text)",
    [{ name: "--editor-handle-height" }],
  ),
  group("How the handle fades in and out beside the block under the pointer (0ms: at once)", [
    { name: "--editor-handle-duration", value: "0ms" },
    { name: "--editor-handle-easing", value: "ease-out" },
  ]),
  group("A hint over an editor button, after the pointer rests on it", [{ name: "--editor-tooltip-delay", value: "600ms" }]),
  group("Its fade in, after the delay (0ms: at once); it goes at once", [
    { name: "--editor-tooltip-duration", value: "150ms" },
    { name: "--editor-tooltip-easing", value: "ease-out" },
    { name: "--editor-tooltip-offset", value: "6px" },
    { name: "--editor-tooltip-background", value: "light-dark(#171717, #fafafa)" },
    { name: "--editor-tooltip-foreground", value: "light-dark(#fafafa, #171717)" },
    { name: "--editor-tooltip-border", value: "transparent" },
    { name: "--editor-tooltip-border-width", value: "0px" },
    { name: "--editor-tooltip-radius", value: "8px" },
    { name: "--editor-tooltip-shadow", value: "none" },
    { name: "--editor-tooltip-padding-x", value: "12px" },
    { name: "--editor-tooltip-padding-y", value: "6px" },
    { name: "--editor-tooltip-font-size", value: "12px" },
    { name: "--editor-tooltip-font-weight", value: "400" },
    { name: "--editor-tooltip-line-height", value: "16px" },
    { name: "--editor-tooltip-gap", value: "6px" },
  ]),
  group("Unset: --editor-tooltip-side, where a style puts them (top or bottom)", [{ name: "--editor-tooltip-side" }]),
  group(
    "Unset, with fallbacks: the text beside a <b>, --editor-tooltip-muted (to the foreground), and the keys, " +
      "--editor-tooltip-key-foreground (to the muted text) and --editor-tooltip-key-font-weight (to the label's)",
    [
      { name: "--editor-tooltip-key-font-weight" },
      { name: "--editor-tooltip-key-foreground", fallback: "--editor-tooltip-muted" },
      { name: "--editor-tooltip-muted", fallback: "--editor-tooltip-foreground" },
    ],
  ),
  group("The keys after the label (row), or under it (column)", [
    { name: "--editor-tooltip-direction", value: "row" },
    { name: "--editor-tooltip-key-height", value: "18px" },
    { name: "--editor-tooltip-key-gap", value: "2px" },
    { name: "--editor-tooltip-key-padding", value: "3px" },
    { name: "--editor-tooltip-key-radius", value: "3px" },
    { name: "--editor-tooltip-key-border", value: "transparent" },
    { name: "--editor-tooltip-key-background", value: "transparent" },
  ]),
  group("The point toward its button: a square of this size turned 45°, in the tooltip's fill", [
    { name: "--editor-tooltip-arrow-display", value: "block" },
    { name: "--editor-tooltip-arrow-size", value: "10px" },
  ]),
  group(
    "Toolbars; a floating one is drawn like a menu unless a style says otherwise. Unset, with fallbacks: " +
      "--editor-toolbar-background, -border, -radius, -shadow and -padding (to the menu's)",
    [
      { name: "--editor-toolbar-border-width", value: "1px" },
      { name: "--editor-toolbar-foreground", value: "currentColor" },
      { name: "--editor-toolbar-hover", value: "light-dark(#f5f5f5, #2a2a2a)" },
      { name: "--editor-toolbar-background", fallback: "--editor-menu-background" },
      { name: "--editor-toolbar-border", fallback: "--editor-menu-border" },
    ],
  ),
  group("A mark that's on: the button stays pressed, as a shadcn Toggle, a shade past hover so the two differ", [
    { name: "--editor-toolbar-active", value: "currentColor" },
    { name: "--editor-toolbar-active-background", value: "light-dark(#e8e8e8, #383838)" },
    { name: "--editor-toolbar-button-size", value: "1.75rem" },
    { name: "--editor-toolbar-button-radius", value: "8px" },
    { name: "--editor-toolbar-active-hover", fallback: "--editor-toolbar-hover" },
  ]),
  group("How fast a button's hover and pressed fills come and go", [
    { name: "--editor-toolbar-button-duration", value: "150ms" },
    { name: "--editor-toolbar-icon-size", value: "1rem" },
    { name: "--editor-toolbar-gap", value: "0.125rem" },
  ]),
  group("Unset, a hovered button keeps the toolbar's foreground: --editor-toolbar-hover-foreground", [
    { name: "--editor-toolbar-hover-foreground", fallback: "--editor-toolbar-foreground" },
  ]),
  group(
    "How the toolbar over a selection appears: after --editor-toolbar-delay, a fade from --editor-toolbar-scale " +
      "over --editor-toolbar-duration (0ms: at once). It goes at once.",
    [
      { name: "--editor-toolbar-duration", value: "0ms" },
      { name: "--editor-toolbar-delay", value: "0ms" },
      { name: "--editor-toolbar-easing", value: "ease" },
      { name: "--editor-toolbar-scale", value: "1" },
    ],
  ),
  group("The find bar: how far in from the top right corner of the frame the text scrolls in", [{ name: "--editor-find-inset", value: "8px" }]),
  group("The message box", [
    { name: "--editor-composer-background", value: "light-dark(#ffffff, #171717)" },
    { name: "--editor-composer-border", value: "light-dark(#e5e5e5, #2e2e2e)" },
    { name: "--editor-composer-border-width", value: "1px" },
    { name: "--editor-composer-focus-border", value: "light-dark(#d4d4d4, #404040)" },
    { name: "--editor-composer-radius", value: "12px" },
    { name: "--editor-composer-shadow", value: "none" },
    { name: "--editor-composer-padding", value: "0.75rem" },
    { name: "--editor-composer-gap", value: "0.5rem" },
    { name: "--editor-composer-text-inset", value: "0.25rem" },
    { name: "--editor-composer-max-height", value: "12rem" },
  ]),
  group("Unset, with a fallback: --editor-composer-focus-shadow, to --editor-composer-shadow", [
    { name: "--editor-composer-focus-shadow", fallback: "--editor-composer-shadow" },
  ]),
  group("Unset, with a fallback: --editor-comment-composer-width, a comment box's width under the selection, to 24rem", [
    { name: "--editor-comment-composer-width" },
  ]),
  group("Unset, with a fallback: --editor-composer-docked-max-height, a reply box's cap (`docked`), to --editor-composer-max-height", [
    { name: "--editor-composer-docked-max-height", fallback: "--editor-composer-max-height" },
  ]),
  group(
    "Unset, with a fallback: --editor-composer-scrollbar-color, the thin scrollbar's thumb and track past the cap " + "(`scrollbar-color`), to the browser's",
    [{ name: "--editor-composer-scrollbar-color" }],
  ),
  group("Around the row of buttons under the text, inside the box's own padding", [{ name: "--editor-composer-footer-padding", value: "0" }]),
  group("How its border and shadow change as it takes and loses focus (0ms: at once)", [
    { name: "--editor-composer-duration", value: "0ms" },
    { name: "--editor-composer-easing", value: "ease" },
    { name: "--editor-send-background", value: "light-dark(#171717, #fafafa)" },
    { name: "--editor-send-foreground", value: "light-dark(#fafafa, #171717)" },
    { name: "--editor-send-disabled-background", value: "light-dark(#f5f5f5, #262626)" },
    { name: "--editor-send-disabled-foreground", value: "light-dark(#a3a3a3, #737373)" },
  ]),
  group("`none` hides the send button while there is nothing to send", [
    { name: "--editor-send-disabled-display", value: "inline-flex" },
    { name: "--editor-send-radius", value: "9999px" },
    { name: "--editor-send-size", value: "2rem" },
    { name: "--editor-send-icon-size", value: "1.1rem" },
  ]),
  group("Unset, with a fallback: --editor-send-width (to its size)", [{ name: "--editor-send-width", fallback: "--editor-send-size" }]),
  group("The attach button beside it: its fill. Unset, with fallbacks: --editor-attach-radius, --editor-attach-hover", [
    { name: "--editor-attach-background", value: "transparent" },
    { name: "--editor-attach-hover", fallback: "--editor-toolbar-hover" },
    { name: "--editor-attach-radius", fallback: "--editor-send-radius" },
  ]),
  group(
    "The files going with a message, in its tray: an image's square, and a file's card as tall. Unset, with " +
      "fallbacks: a file's remove button, --editor-attachment-remove-background, -foreground (to --editor-background) " +
      "and -inset, how far inside the card's corner it sits (-0.375rem, over the corner)",
    [
      { name: "--editor-attachment-size", value: "3.5rem" },
      { name: "--editor-attachment-radius", value: "0.625rem" },
      { name: "--editor-attachment-background", value: "light-dark(#f5f5f5, #262626)" },
      { name: "--editor-attachment-border", value: "light-dark(#e5e5e5, #2e2e2e)" },
      { name: "--editor-attachment-remove-background", fallback: "--editor-foreground" },
      { name: "--editor-attachment-remove-foreground", fallback: "--editor-background" },
      { name: "--editor-attachment-remove-inset" },
      { name: "--editor-background" },
    ],
  ),
  group(
    "A message shown, from @editor-components/message. Its text is the editor's; unset, with fallbacks: " +
      "--editor-message-font, --editor-message-font-size, --editor-message-line-height, --editor-message-font-weight, " +
      "--editor-message-letter-spacing and --editor-message-block-gap",
    [
      { name: "--editor-message-block-gap", fallback: "--editor-block-gap" },
      { name: "--editor-message-font", fallback: "--editor-font" },
      { name: "--editor-message-font-size", fallback: "--editor-font-size" },
      { name: "--editor-message-font-weight", fallback: "--editor-font-weight" },
      { name: "--editor-message-letter-spacing", fallback: "--editor-letter-spacing" },
      { name: "--editor-message-line-height", fallback: "--editor-line-height" },
    ],
  ),
  group("A message in a bubble (the registry's `variant=\"bubble\"`): one's own, in a conversation", [
    { name: "--editor-message-bubble-background", value: "light-dark(#f5f5f5, #262626)" },
    { name: "--editor-message-bubble-foreground", value: "inherit" },
    { name: "--editor-message-bubble-radius", value: "1.125rem" },
    { name: "--editor-message-bubble-padding", value: "0.5rem 1rem" },
    { name: "--editor-message-bubble-max-width", value: "80%" },
  ]),
  group(
    "Unset: --editor-message-bubble-font-size and --editor-message-bubble-line-height. A bubble's text is the " +
      "editor's own, as in the box that wrote it, not a reply's --editor-message-*",
    [{ name: "--editor-message-bubble-font-size" }, { name: "--editor-message-bubble-line-height" }],
  ),
  group("The caret after the last character while a message streams: a dot that pulses", [
    { name: "--editor-message-caret-size", value: "0.625em" },
    { name: "--editor-message-caret-gap", value: "0.25em" },
    { name: "--editor-message-caret-radius", value: "9999px" },
    { name: "--editor-message-caret-color", value: "currentColor" },
    { name: "--editor-message-caret-duration", value: "1.2s" },
  ]),
  group("Mentions in the text, from @editor-components/mentions", [
    { name: "--editor-mention-background", value: "light-dark(rgb(0 0 0 / 0.05), rgb(255 255 255 / 0.08))" },
    { name: "--editor-mention-foreground", value: "inherit" },
    { name: "--editor-mention-radius", value: "4px" },
    { name: "--editor-mention-padding", value: "0 0.125em" },
    { name: "--editor-mention-font-weight", value: "500" },
    { name: "--editor-mention-prefix-opacity", value: "1" },
    { name: "--editor-mention-selected-background", value: "light-dark(rgb(35 131 226 / 0.14), rgb(35 131 226 / 0.28))" },
  ]),
  group("A mention's icon (an emoji or picture). Unset, with a fallback: its identifier's color (an issue's ENG-123), " + "--editor-mention-identifier-color", [
    { name: "--editor-mention-icon-size", value: "1.1em" },
    { name: "--editor-mention-icon-gap", value: "0.2em" },
    { name: "--editor-mention-identifier-color", fallback: "--editor-muted" },
  ]),
  group("People in the `@` menu", [
    { name: "--editor-mention-weight", value: "500" },
    { name: "--editor-avatar-background", value: "light-dark(#f5f5f5, #262626)" },
    { name: "--editor-avatar-foreground", value: "light-dark(#171717, #fafafa)" },
    { name: "--editor-avatar-radius", value: "4px" },
  ]),
  group(
    "What a look can set that the text draws as before while unset, each read where it is drawn. The text: " +
      "--editor-min-height (1lh); --editor-strong-weight (bolder); a link's --editor-link-weight, -decoration " +
      "(underline) and -hover-decoration; each heading level's --editor-h1-weight, -line-height, -letter-spacing and " +
      "-foreground (to -h6-, then every heading's, and --editor-heading-foreground, the text's), " +
      "--editor-heading-margin-end (0) and a toggle heading's --editor-toggle-h1-margin-start (to -h6-). The room " +
      "between blocks, each off while unset: --editor-h1-gap-after (to -h6-), after a heading; --editor-box-gap, " +
      "around code, a quote or a divider, and --editor-h1-box-gap (to -h6-) after a heading; " +
      "--editor-list-gap-after-text, a list under a paragraph; and, with fallbacks, --editor-list-run-gap, " +
      "--editor-checklist-run-gap and --editor-list-kind-gap (flat items of another kind). Quotes: " +
      "--editor-quote-margin-block, and --editor-quote-bar-width, -radius and -color, the rule as a bar of its own. " +
      "Code: --editor-code-inline-background, -border, -shadow and -decoration-break; --editor-code-block-border, " +
      "-margin-inline-end, -first-margin-start; --editor-code-text-line-height, code's own lines under the block's. " +
      "Lists: --editor-list-markers: boxed-bullets, and --editor-list-marker-offset (0px). To-dos: " +
      "--editor-checklist-inset (0px), -cursor (pointer), -check-position (center), and checked text's " +
      "-checked-foreground, -checked-decoration and -checked-opacity. Mentions: --editor-mention-margin-inline, a " +
      "page's --editor-page-mention-* and a date's --editor-date-mention-*; the query chip's " +
      "--editor-autocomplete-query-border and -margin-inline, and `@`'s --editor-mention-query-*. Tables: " +
      "--editor-table-font-size, -line-height, -breakout-page-inset (0, or 1 to add the page's inset). The selection " +
      "while a comment is written: --editor-commenting-selection-background, -underline and -underline-offset. A " +
      "message's --editor-message-code-inline-*.",
    [
      { name: "--editor-autocomplete-query-border" },
      { name: "--editor-box-gap" },
      { name: "--editor-checklist-inset" },
      { name: "--editor-checklist-run-gap", fallback: "--editor-list-run-gap" },
      { name: "--editor-code-block-border" },
      { name: "--editor-code-inline-background", fallback: "--editor-code-background" },
      { name: "--editor-code-text-line-height" },
      { name: "--editor-commenting-selection-background", fallback: "--editor-inactive-selection" },
      { name: "--editor-commenting-selection-underline" },
      { name: "--editor-commenting-selection-underline-offset" },
      { name: "--editor-h1-box-gap" },
      { name: "--editor-h1-gap-after" },
      { name: "--editor-h1-weight", fallback: "--editor-heading-weight" },
      { name: "--editor-heading-foreground" },
      { name: "--editor-heading-margin-end" },
      { name: "--editor-link-weight" },
      { name: "--editor-list-gap-after-text" },
      { name: "--editor-list-kind-gap", fallback: "--editor-list-item-gap" },
      { name: "--editor-list-marker-offset" },
      { name: "--editor-list-run-gap", fallback: "--editor-block-gap" },
      { name: "--editor-mention-margin-inline" },
      { name: "--editor-min-height" },
      { name: "--editor-quote-bar-width" },
      { name: "--editor-quote-margin-block" },
      { name: "--editor-strong-weight" },
      { name: "--editor-table-font-size" },
      { name: "--editor-toggle-h1-margin-start", fallback: "--editor-h1-margin-start" },
    ],
  ),
  group("A toggle heading's room above it, per level (h2 to h6): unset, that heading level's own", [
    { name: "--editor-toggle-h2-margin-start", fallback: "--editor-h2-margin-start" },
    { name: "--editor-toggle-h3-margin-start", fallback: "--editor-h3-margin-start" },
    { name: "--editor-toggle-h4-margin-start", fallback: "--editor-h4-margin-start" },
    { name: "--editor-toggle-h5-margin-start", fallback: "--editor-h5-margin-start" },
    { name: "--editor-toggle-h6-margin-start", fallback: "--editor-h6-margin-start" },
  ]),
  group(
    "Each heading level's own look, h1 to h6: its color and letter spacing, and, from h2, its line height and " +
      "weight, the room above it (padding-start), the gap after it (gap-after) and before a boxed block under it " +
      "(box-gap). Unset, the headings' own",
    [
      { name: "--editor-h1-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h1-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h2-box-gap" },
      { name: "--editor-h2-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h2-gap-after" },
      { name: "--editor-h2-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h2-line-height", fallback: "--editor-heading-line-height" },
      { name: "--editor-h2-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-h2-weight", fallback: "--editor-heading-weight" },
      { name: "--editor-h3-box-gap" },
      { name: "--editor-h3-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h3-gap-after" },
      { name: "--editor-h3-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h3-line-height", fallback: "--editor-heading-line-height" },
      { name: "--editor-h3-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-h3-weight", fallback: "--editor-heading-weight" },
      { name: "--editor-h4-box-gap" },
      { name: "--editor-h4-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h4-gap-after" },
      { name: "--editor-h4-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h4-line-height", fallback: "--editor-heading-line-height" },
      { name: "--editor-h4-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-h4-weight", fallback: "--editor-heading-weight" },
      { name: "--editor-h5-box-gap" },
      { name: "--editor-h5-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h5-gap-after" },
      { name: "--editor-h5-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h5-line-height", fallback: "--editor-heading-line-height" },
      { name: "--editor-h5-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-h5-weight", fallback: "--editor-heading-weight" },
      { name: "--editor-h6-box-gap" },
      { name: "--editor-h6-foreground", fallback: "--editor-heading-foreground" },
      { name: "--editor-h6-gap-after" },
      { name: "--editor-h6-letter-spacing", fallback: "--editor-heading-letter-spacing" },
      { name: "--editor-h6-line-height", fallback: "--editor-heading-line-height" },
      { name: "--editor-h6-padding-start", fallback: "--editor-block-padding-block" },
      { name: "--editor-h6-weight", fallback: "--editor-heading-weight" },
    ],
  ),
  group("The handle beside each block: its Add and drag buttons' widths and icons, their color and corners, and how far it sits from the text", [
    { name: "--editor-handle-add-icon-size", fallback: "--editor-handle-icon-size" },
    { name: "--editor-handle-add-width" },
    { name: "--editor-handle-drag-icon-size", fallback: "--editor-handle-icon-size" },
    { name: "--editor-handle-drag-width" },
    { name: "--editor-handle-foreground", fallback: "--editor-muted" },
    { name: "--editor-handle-icon-size" },
    { name: "--editor-handle-offset" },
    { name: "--editor-handle-radius", fallback: "--editor-toolbar-button-radius" },
  ]),
  group("A link's card (`LinkPreview`): its text's size and line height, the muted address, its padding and corners", [
    { name: "--editor-link-preview-font-size" },
    { name: "--editor-link-preview-line-height" },
    { name: "--editor-link-preview-muted", fallback: "--editor-menu-muted" },
    { name: "--editor-link-preview-padding" },
    { name: "--editor-link-preview-radius", fallback: "--editor-menu-radius" },
  ]),
  group("A link's text decoration, and on hover; a suggested page's icon in the link field", [
    { name: "--editor-link-decoration" },
    { name: "--editor-link-hover-decoration", fallback: "--editor-link-decoration" },
    { name: "--editor-link-suggestion-icon", fallback: "--editor-menu-muted" },
  ]),
  group("The text typed after @ while the menu is open: its box, border, corners and the room around it", [
    { name: "--editor-mention-query-background", fallback: "--editor-autocomplete-query-background" },
    { name: "--editor-mention-query-border", fallback: "--editor-autocomplete-query-border" },
    { name: "--editor-mention-query-margin-inline", fallback: "--editor-autocomplete-query-margin-inline" },
    { name: "--editor-mention-query-padding", fallback: "--editor-autocomplete-query-padding" },
    { name: "--editor-mention-query-radius", fallback: "--editor-autocomplete-query-radius" },
  ]),
  group('A badge in a menu row (a count, "New"): its size, colors, padding and corners', [
    { name: "--editor-menu-badge-background", fallback: "--editor-menu-highlight" },
    { name: "--editor-menu-badge-foreground", fallback: "--editor-accent" },
    { name: "--editor-menu-badge-padding-x" },
    { name: "--editor-menu-badge-padding-y" },
    { name: "--editor-menu-badge-radius" },
    { name: "--editor-menu-badge-size" },
  ]),
  group("A menu's preview beside it (the slash menu's block preview): shown or not, its size, colors, padding, corners and shadow", [
    { name: "--editor-menu-preview-background", fallback: "--editor-menu-background" },
    { name: "--editor-menu-preview-border-width", fallback: "--editor-menu-border-width" },
    { name: "--editor-menu-preview-display" },
    { name: "--editor-menu-preview-foreground", fallback: "--editor-menu-foreground" },
    { name: "--editor-menu-preview-gap" },
    { name: "--editor-menu-preview-padding" },
    { name: "--editor-menu-preview-radius", fallback: "--editor-menu-radius" },
    { name: "--editor-menu-preview-shadow", fallback: "--editor-menu-shadow" },
    { name: "--editor-menu-preview-width" },
  ]),
  group(
    "More of a menu: its first group label's padding, its focus ring, its footer's rule, a mention row's identifier " +
      "column, its label padding; a shortcut's key boxes and a color swatch's square, for menus that draw them",
    [
      { name: "--editor-menu-first-group-label-padding", fallback: "--editor-menu-group-label-padding" },
      { name: "--editor-menu-focus-ring" },
      { name: "--editor-menu-footer-border-width" },
      { name: "--editor-menu-identifier-width" },
      { name: "--editor-menu-key-border" },
      { name: "--editor-menu-key-radius" },
      { name: "--editor-menu-key-size" },
      { name: "--editor-menu-label-padding" },
      { name: "--editor-menu-swatch-font-size", fallback: "--editor-color-swatch-font-size" },
      { name: "--editor-menu-swatch-radius", fallback: "--editor-color-swatch-radius" },
      { name: "--editor-menu-swatch-size", fallback: "--editor-color-swatch-size" },
    ],
  ),
  group("Code in a line in a sent message: unset, the editor's own", [
    { name: "--editor-message-code-inline-background", fallback: "--editor-code-inline-background" },
    { name: "--editor-message-code-inline-font-size", fallback: "--editor-code-inline-font-size" },
    { name: "--editor-message-code-inline-padding", fallback: "--editor-code-inline-padding" },
    { name: "--editor-message-code-inline-radius", fallback: "--editor-code-inline-radius" },
  ]),
  group("The page outline (the table of contents beside the page): its box, colors, hover, corners and shadow", [
    { name: "--editor-outline-active-foreground", fallback: "--editor-accent" },
    { name: "--editor-outline-background", fallback: "--editor-menu-background" },
    { name: "--editor-outline-foreground", fallback: "--editor-muted" },
    { name: "--editor-outline-hover-background" },
    { name: "--editor-outline-hover-foreground", fallback: "--editor-foreground" },
    { name: "--editor-outline-radius", fallback: "--editor-menu-radius" },
    { name: "--editor-outline-shadow", fallback: "--editor-menu-shadow" },
  ]),
  group("A mention of a page: its color, icon, underline and the room beside it", [
    { name: "--editor-page-mention-decoration" },
    { name: "--editor-page-mention-foreground", fallback: "--editor-mention-foreground" },
    { name: "--editor-page-mention-icon-gap", fallback: "--editor-mention-icon-gap" },
    { name: "--editor-page-mention-icon-size", fallback: "--editor-mention-icon-size" },
    { name: "--editor-page-mention-margin-inline", fallback: "--editor-mention-margin-inline" },
    { name: "--editor-page-mention-underline" },
    { name: "--editor-page-mention-underline-offset" },
    { name: "--editor-page-mention-underline-thickness" },
  ]),
  group("A page's header actions (Add icon, Add cover): their color, hover and inset", [
    { name: "--editor-page-action-foreground", fallback: "--editor-muted" },
    { name: "--editor-page-action-hover", fallback: "--editor-menu-hover" },
    { name: "--editor-page-actions-inset" },
  ]),
  group("The page's inline inset, which a table set to break out of the column adds to its own", [{ name: "--editor-page-inset" }]),
  group("A table's add-row and add-column bars: their size, offset, border, colors and icon", [
    { name: "--editor-table-add-border" },
    { name: "--editor-table-add-foreground", fallback: "--editor-menu-muted" },
    { name: "--editor-table-add-hover", fallback: "--editor-menu-highlight" },
    { name: "--editor-table-add-icon-size" },
    { name: "--editor-table-add-offset" },
    { name: "--editor-table-add-radius", fallback: "--editor-menu-item-radius" },
    { name: "--editor-table-add-size" },
  ]),
  group("A table cell's line height: unset, the text's", [{ name: "--editor-table-line-height" }]),
  group("The table of contents block: a heading's depth (which the part sets) and a row's hover", [
    { name: "--editor-toc-depth" },
    { name: "--editor-toc-hover", fallback: "--editor-menu-highlight" },
  ]),
  group("The selection toolbar: its corners and shadow, and its menus' least width", [
    { name: "--editor-toolbar-menu-min-width" },
    { name: "--editor-toolbar-radius", fallback: "--editor-menu-radius" },
    { name: "--editor-toolbar-shadow", fallback: "--editor-menu-shadow" },
  ]),
  group("A quote's bar: its color and corners", [{ name: "--editor-quote-bar-color" }, { name: "--editor-quote-bar-radius" }]),
  group("An image, video or embed's frame: its width, height and aspect, which the part sets from the block", [
    { name: "--editor-media-aspect" },
    { name: "--editor-media-height" },
    { name: "--editor-media-width" },
  ]),
  group("A column's share of its row, which the part sets, and while a resize previews it", [
    { name: "--editor-column-preview-width", fallback: "--editor-column-width" },
    { name: "--editor-column-width" },
  ]),
  group("The message box: its height while expanded, and the least height once its text has a row to itself", [
    { name: "--editor-composer-expanded-height" },
    { name: "--editor-composer-multiline-min-height" },
  ]),
  group(
    "More of code: an action's hover color, the language label's padding, whether a block scrolls as a whole or its " +
      "code alone (code), and the highlighter's theme colors, which the part sets",
    [
      { name: "--editor-code-action-hover-foreground", fallback: "--editor-code-header-active-foreground" },
      { name: "--editor-code-language-padding-inline" },
      { name: "--editor-code-scroll" },
      { name: "--editor-code-theme-background" },
      { name: "--editor-code-theme-foreground" },
    ],
  ),
  group("A to-do's checkbox cursor", [{ name: "--editor-checklist-cursor" }]),
  group("A date mention's text: unset, a mention's", [
    { name: "--editor-date-mention-font-weight", fallback: "--editor-mention-font-weight" },
    { name: "--editor-date-mention-foreground", fallback: "--editor-mention-foreground" },
  ]),
  group("The date picker's days: each cell's square, and its corners", [{ name: "--editor-calendar-cell-radius" }, { name: "--editor-calendar-cell-size" }]),
  group(
    "A color menu's swatch (`ColorSwatch`): its square, its corners and the letter in it; a menu's " +
      "--editor-menu-swatch-* come first. Its 1px ring, --editor-swatch-ring-<color> by its color, else " +
      "--editor-swatch-ring",
    [
      { name: "--editor-color-swatch-size" },
      { name: "--editor-color-swatch-radius" },
      { name: "--editor-color-swatch-font-size" },
      { name: "--editor-swatch-ring", fallback: "--editor-menu-border" },
      { name: "--editor-swatch-ring-gray" },
      { name: "--editor-swatch-ring-brown" },
      { name: "--editor-swatch-ring-orange" },
      { name: "--editor-swatch-ring-yellow" },
      { name: "--editor-swatch-ring-green" },
      { name: "--editor-swatch-ring-blue" },
      { name: "--editor-swatch-ring-purple" },
      { name: "--editor-swatch-ring-pink" },
      { name: "--editor-swatch-ring-red" },
    ],
  ),
  group("A scrolling list's fading edges (`editor-fade`): the mask, and how far it fades at the start and the end", [
    { name: "--editor-fade" },
    { name: "--editor-fade-start" },
    { name: "--editor-fade-end" },
  ]),
];

/** Every token, in groups, in the order tokens.css sets them. */
export const tokenGroups: readonly TokenGroup[] = groups;

/** The menu tokens a menu can set for itself by its name (`data-menu`), as --editor-<name>-menu-item-height; a Base UI menu also by --editor-action-menu-*. */
export const menuScopedTokens = [
  "menu-origin",
  "menu-width",
  "menu-max-height",
  "menu-radius",
  "menu-shadow",
  "menu-padding-block",
  "menu-font-weight",
  "menu-item-height",
  "menu-item-padding-x",
  "menu-item-padding-y",
  "menu-item-radius",
  "menu-item-icon-size",
  "menu-hover",
  "menu-hover-foreground",
  "menu-highlight",
  "menu-highlight-foreground",
  "menu-label-padding",
  "menu-group-label-display",
  "menu-group-label-padding",
  "menu-separator-margin",
  "menu-separator-margin-after",
  "menu-shortcut-gap",
  "menu-key-size",
  "menu-key-border",
  "menu-key-radius",
  "menu-match-background",
  "menu-match-color",
  "menu-swatch-size",
  "menu-swatch-radius",
  "menu-swatch-font-size",
] as const;

/** The text's tokens a message box can set for itself, as --editor-composer-h1-size. */
export const composerScopedTokens = [
  "h1-size",
  "h2-size",
  "h3-size",
  "h1-line-height",
  "heading-line-height",
  "h1-weight",
  "h2-weight",
  "h3-weight",
  "heading-weight",
  "h1-margin-start",
  "h2-margin-start",
  "h3-margin-start",
  "heading-margin-end",
  "list-indent",
  "list-item-gap",
  "list-run-gap",
  "quote-border",
  "quote-foreground",
  "quote-padding",
  "code-inline-background",
  "code-inline-font-size",
  "code-inline-padding",
  "code-inline-radius",
  "code-block-background",
  "code-block-foreground",
  "code-block-radius",
  "code-block-font-size",
  "code-block-line-height",
  "code-block-padding-block",
  "code-block-padding-inline",
  "code-block-margin-block",
  "code-block-margin-inline-end",
  "code-block-first-margin-start",
  "code-text",
  "code-text-line-height",
  "code-comment",
  "code-comment-font-style",
  "code-keyword",
  "code-operator",
  "code-punctuation",
  "code-string",
  "code-regex",
  "code-number",
  "code-constant",
  "code-function",
  "code-type",
  "code-variable",
  "code-property",
  "code-attribute",
  "code-tag",
] as const;

/** The tokens a comment popover can set for what is in it, as --editor-comment-popover-font-size. */
export const commentPopoverScopedTokens = [
  "font-size",
  "block-padding-block",
  "block-padding-inline",
  "composer-background",
  "composer-border",
  "composer-focus-border",
  "composer-radius",
  "composer-shadow",
  "composer-padding",
  "composer-gap",
  "composer-text-inset",
  "send-size",
  "send-icon-size",
  "send-background",
  "send-foreground",
  "send-disabled-background",
  "send-disabled-foreground",
  "menu-shadow",
  "menu-width",
  "menu-max-height",
  "menu-item-height",
] as const;

type Declared = (typeof groups)[number] extends TokenGroup<infer Name> ? Name : never;
/** A menu's own value of a menu token, for its name (`data-menu`), as --editor-block-menu-item-height. */
type MenuScoped = `--editor-${string}-${(typeof menuScopedTokens)[number]}`;
type ComposerScoped = `--editor-composer-${(typeof composerScopedTokens)[number]}`;
type CommentPopoverScoped = `--editor-comment-popover-${(typeof commentPopoverScopedTokens)[number]}`;

/** An --editor-* token. */
export type EditorToken = Declared | MenuScoped | ComposerScoped | CommentPopoverScoped;

/** Every token but a menu's own (`MenuScoped`), which any menu name makes. */
export const editorTokens: ReadonlySet<string> = new Set<string>([
  ...groups.flatMap((group) => group.tokens.map((token) => token.name)),
  ...composerScopedTokens.map((token) => `--editor-composer-${token}`),
  ...commentPopoverScopedTokens.map((token) => `--editor-comment-popover-${token}`),
]);

// Any menu name but `outer`, the registry's own name for the value around a scoped part.
const menuScoped = new RegExp(`^--editor-(?!outer-)[a-z][a-z0-9-]*-(?:${menuScopedTokens.join("|")})$`);

/** Whether `name` is a token. */
export const isEditorToken = (name: string): name is EditorToken => editorTokens.has(name) || menuScoped.test(name);
