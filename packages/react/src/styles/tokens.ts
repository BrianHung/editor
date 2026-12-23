/*
 * The editor's own tokens, in one place: the sizes and spacing a part needs that shadcn/ui has no
 * variable for, and the values a part sets as it runs. Colors, borders, corners and shadows aren't
 * here: every part reads shadcn's variables (--background, --popover, --border, --ring, --radius,
 * --muted-foreground) directly, so the editor takes your shadcn theme. tokens.css (the defaults)
 * and tokens.stylex.ts are written from this file (`npm run gen:tokens -w @editor-components/react`),
 * and `npm run check` refuses a token a stylesheet or part names that isn't here. It is public API:
 * a token here is one you can set, and keeps its meaning.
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
  /** What a part reads in its place while it is unset, when that is no token: a shadcn/ui variable or a value. */
  readonly reads?: string;
  /** What this token does. */
  readonly doc?: string;
}

/** Tokens that go together, under a heading for what they are for. */
export interface TokenGroup<Name extends TokenName = TokenName> {
  readonly heading: string;
  readonly tokens: readonly TokenSpec<Name>[];
}

// Each group keeps its tokens' names as literal types, for `EditorToken`; its heading, docs and values stay strings.
const group = <const Name extends TokenName>(heading: string, tokens: readonly TokenSpec<Name>[]): TokenGroup<Name> => ({ heading, tokens });

const groups = [
  group("Type", [
    { name: "--editor-font", value: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)", doc: "The text's typeface; --font-sans is Tailwind's." },
    {
      name: "--editor-font-mono",
      value: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
      doc: "Code's typeface; --font-mono is Tailwind's.",
    },
    { name: "--editor-font-size", value: "1rem", doc: "The text's size; headings scale from it." },
    { name: "--editor-line-height", value: "1.5", doc: "The text's line height." },
  ]),
  group("Spacing", [
    { name: "--editor-block-gap", value: "0.125rem", doc: "Between one block and the next." },
    { name: "--editor-list-indent", value: "1.6em", doc: "How far in each level's text is." },
    { name: "--editor-min-height", doc: "The editor's least height. Without it, 1lh." },
  ]),
  group("List markers, by level: a list's own level, then the next, then the third; deeper levels take them again", [
    { name: "--editor-bullet-1", value: "disc", doc: "A bulleted list's marker: any `list-style-type`, such as `editor-small-square`." },
    { name: "--editor-bullet-2", value: "circle", doc: "A bullet in a bulleted list." },
    { name: "--editor-bullet-3", value: "square", doc: "A bullet two bulleted lists in." },
    { name: "--editor-number-1", value: "decimal", doc: "A numbered list's counter style." },
    { name: "--editor-number-2", value: "lower-alpha", doc: "A numbered list in a numbered list." },
    { name: "--editor-number-3", value: "lower-roman", doc: "Two numbered lists in." },
    { name: "--editor-bullet-deep", doc: "Every bullet past the third level. Left out, the three levels repeat." },
    { name: "--editor-number-deep", doc: "Every number past the third level. Left out, the three levels repeat." },
    { name: "--editor-bullet-font", doc: "A bullet's font, as the `font` shorthand, such as `24px/1 Arial`. Left out, the item's own." },
    { name: "--editor-number-font", doc: "A number's font, as the `font` shorthand. Left out, the item's own." },
    {
      name: "--editor-number-numerals",
      value: "tabular-nums",
      doc: "A number's figures. The browser's own, tabular, line them up down a list; `normal` sets them as the text does.",
    },
    {
      name: "--editor-bullet-layout",
      value: "outside",
      doc: "`outside`: the browser's own bullet, hung before the text. `box`: the bullet drawn centred in the marker's box, in the bullet font.",
    },
    { name: "--editor-bullet-shift", value: "0px", doc: "A boxed bullet's nudge down from its line, or up where negative." },
    { name: "--editor-number-layout", value: "outside", doc: "`outside` or `box`, as `--editor-bullet-layout`, for numbers." },
    { name: "--editor-list-marker-width", fallback: "--editor-list-indent", doc: "The box a marker or a to-do's box is centred in." },
    { name: "--editor-list-marker-inset", value: "0px", doc: "From a list's start to its marker's box, in a boxed layout." },
    {
      name: "--editor-list-padding",
      fallback: "--editor-list-indent",
      doc: "In a boxed layout, from a list's start to its items: the rest of the indent is each item's own, and holds its marker.",
    },
    { name: "--editor-list-item-padding", value: "0px", doc: "Above and below each line of a list item, and its marker." },
    { name: "--editor-list-space", value: "0px", doc: "Above and below a run of lists and to-dos at the top level." },
  ]),
  group("To-dos", [
    {
      name: "--editor-checkbox-layout",
      value: "outside",
      doc: "`outside`: a to-do's box at the marker inset, its text a gap after it. `box`: centred in the marker's box, its text at the indent.",
    },
    { name: "--editor-checkbox-inset", value: "0px", doc: "From the list's start to a to-do's box, outside a boxed layout." },
    { name: "--editor-checkbox-size", value: "1em", doc: "A to-do's box." },
    { name: "--editor-checkbox-gap", value: "0.5rem", doc: "From a to-do's box to its text." },
    { name: "--editor-checkbox-shift", value: "0.05em", doc: "How far below the line's middle the box sits." },
    { name: "--editor-checkbox-radius", value: "0.2em", doc: "The box's corners." },
    { name: "--editor-checkbox-border-width", value: "1.5px", doc: "The box's border." },
    { name: "--editor-checkbox-border", reads: "currentColor", doc: "The box's border color." },
    { name: "--editor-checkbox-checked", reads: "var(--primary, light-dark(#2563eb, #60a5fa))", doc: "A ticked box's fill and border." },
    { name: "--editor-checkbox-mark-color", reads: "var(--primary-foreground, #fff)", doc: "The tick." },
    { name: "--editor-checkbox-mark", doc: "The tick's shape, as a `mask`: an image, its position and size." },
  ]),
  group("Blocks: the room around each top-level block", [
    { name: "--editor-block-padding", value: "0px", doc: "At each side of a top-level block: inside a line of text, outside a box." },
    { name: "--editor-text-padding", value: "0px", doc: "Above and below each top-level line of text: a paragraph, a heading." },
    { name: "--editor-box-space", value: "0px", doc: "Past the gap between blocks, above and below a box of text at the top level: code, a quote, a callout." },
    { name: "--editor-divider-space", value: "0.5rem", doc: "Above and below a divider." },
    { name: "--editor-divider-color", reads: "var(--border, light-dark(#e5e5e5, #2e2e2e))", doc: "A divider's line." },
  ]),
  group("Headings, by level", [
    { name: "--editor-h1-size", value: "1.875em", doc: "A level 1 heading's size." },
    { name: "--editor-h1-space", value: "1.4em", doc: "Above a level 1 heading, outside it." },
    { name: "--editor-h1-padding", value: "0px", doc: "Above a top-level heading 1, inside it." },
    { name: "--editor-h2-size", value: "1.5em", doc: "A level 2 heading's size." },
    { name: "--editor-h2-space", value: "1.2em", doc: "Above a level 2 heading, outside it." },
    { name: "--editor-h2-padding", value: "0px", doc: "Above a top-level heading 2, inside it." },
    { name: "--editor-h3-size", value: "1.25em", doc: "A level 3 heading's size." },
    { name: "--editor-h3-space", value: "1em", doc: "Above a level 3 heading, outside it." },
    { name: "--editor-h3-padding", value: "0px", doc: "Above a top-level heading 3, inside it." },
    { name: "--editor-h4-size", value: "1.125em", doc: "A level 4 heading's size." },
    { name: "--editor-h4-space", value: "1em", doc: "Above a level 4 heading, outside it." },
    { name: "--editor-h4-padding", value: "0px", doc: "Above a top-level heading 4, inside it." },
    { name: "--editor-h5-size", value: "1em", doc: "A level 5 heading's size." },
    { name: "--editor-h5-space", value: "1em", doc: "Above a level 5 heading, outside it." },
    { name: "--editor-h5-padding", value: "0px", doc: "Above a top-level heading 5, inside it." },
    { name: "--editor-h6-size", value: "0.875em", doc: "A level 6 heading's size." },
    { name: "--editor-h6-space", value: "1em", doc: "Above a level 6 heading, outside it." },
    { name: "--editor-h6-padding", value: "0px", doc: "Above a top-level heading 6, inside it." },
    { name: "--editor-heading-weight", value: "600", doc: "Every heading's weight." },
    { name: "--editor-heading-line-height", value: "1.3", doc: "Every heading's line height." },
  ]),
  group("Text", [
    { name: "--editor-bold-weight", value: "bolder", doc: "Bold text's weight." },
    { name: "--editor-link-color", reads: "currentColor", doc: "A link's text." },
    { name: "--editor-link-weight", value: "inherit", doc: "A link's weight." },
    { name: "--editor-link-opacity", value: "1", doc: "A link's opacity, to fade it against the text." },
    { name: "--editor-link-decoration", value: "underline", doc: "A link's line, as `text-decoration-line`: `none` draws none." },
    { name: "--editor-link-hover-decoration", fallback: "--editor-link-decoration", doc: "A link's line under the pointer." },
    { name: "--editor-link-underline", reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))", doc: "A link's underline color." },
    { name: "--editor-link-underline-width", value: "auto", doc: "A link's underline thickness." },
    { name: "--editor-link-underline-offset", value: "3px", doc: "How far below a link's text its underline is." },
    { name: "--editor-code-radius", value: "0.25em", doc: "Inline code's corners." },
    { name: "--editor-code-border", value: "none", doc: "Inline code's border, as the `border` shorthand." },
    { name: "--editor-code-shadow", value: "none", doc: "Inline code's shadow, such as a hairline ring." },
    { name: "--editor-code-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "Inline code's fill." },
    { name: "--editor-code-color", value: "currentColor", doc: "Inline code's text." },
    { name: "--editor-code-padding", value: "0.1em 0.3em", doc: "Inline code's padding." },
    { name: "--editor-code-font-size", value: "0.85em", doc: "Inline code's size." },
    { name: "--editor-code-line-height", reads: "inherit", doc: "Inline code's line height." },
  ]),
  group("Code blocks, quotes and callouts", [
    { name: "--editor-code-block-border", value: "none", doc: "A code block's border, as the `border` shorthand." },
    { name: "--editor-code-block-radius", reads: "max(0px, calc(var(--radius, 8px) - 2px))", doc: "A code block's corners." },
    { name: "--editor-code-block-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "A code block's fill." },
    { name: "--editor-code-block-padding-block", value: "1rem", doc: "Above and below a code block's lines." },
    { name: "--editor-code-block-padding-inline", value: "1rem", doc: "At the sides of a code block's lines." },
    { name: "--editor-code-header-space", value: "0.875rem", doc: "The room a code block keeps above its lines for its language and copy buttons." },
    { name: "--editor-code-block-color", reads: "inherit", doc: "A code block's text, where its code has no colors of its own." },
    { name: "--editor-code-block-font-size", value: "0.85em", doc: "A code block's text size." },
    { name: "--editor-code-block-line-height", reads: "inherit", doc: "A code block's line height." },
    { name: "--editor-code-block-tab-size", reads: "inherit", doc: "How wide a tab is in a code block." },
    {
      name: "--editor-code-button-color",
      reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))",
      doc: "The buttons on a code block: its language, copy.",
    },
    {
      name: "--editor-code-button-active-color",
      reads: "var(--foreground, light-dark(#171717, #fafafa))",
      doc: "A code block's button while pressed or under the pointer.",
    },
    { name: "--editor-quote-border", value: "3px solid currentColor", doc: "A quote's bar, as the `border` shorthand." },
    { name: "--editor-quote-padding", value: "0 0 0 0.9em", doc: "Inside a quote." },
    { name: "--editor-callout-border", value: "none", doc: "A callout's border, as the `border` shorthand." },
    { name: "--editor-callout-radius", reads: "max(0px, calc(var(--radius, 8px) - 2px))", doc: "A callout's corners." },
    { name: "--editor-callout-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "A callout's fill." },
    { name: "--editor-callout-padding", value: "1rem", doc: "Inside a callout." },
    { name: "--editor-callout-gap", value: "0.5rem", doc: "From a callout's icon to its text." },
  ]),
  group("Done to-dos", [
    { name: "--editor-todo-done-color", reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))", doc: "A ticked to-do's text." },
    { name: "--editor-todo-done-decoration", value: "line-through", doc: "A ticked to-do's line through its text, as the `text-decoration` shorthand." },
    { name: "--editor-todo-done-opacity", value: "1", doc: "A ticked to-do's opacity." },
  ]),
  group("The `/`, `@` or `:` being typed, while its menu is open", [
    { name: "--editor-query-padding-block", value: "0px", doc: "Above and below the chip. Past the line's height, it reaches over the lines around it." },
    { name: "--editor-query-padding-start", value: "0.25rem", doc: "Before the text; the chip reaches back as far, so the text stays where it was." },
    { name: "--editor-query-padding-end", value: "0.25rem", doc: "After the text, reaching as far past it." },
    { name: "--editor-query-border", value: "none", doc: "The chip's border, as the `border` shorthand." },
    { name: "--editor-query-radius", value: "0.375rem", doc: "The chip's corners." },
    { name: "--editor-query-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "The chip's fill." },
  ]),
  group("Placeholders", [
    {
      name: "--editor-placeholder",
      reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))",
      doc: "The hint an empty block shows, and invisible characters.",
    },
  ]),
  group("Equations", [
    { name: "--editor-error-background", value: "light-dark(rgb(253 235 236), rgb(80 44 41))", doc: "Behind an equation that doesn't parse." },
  ]),
  group("Tables' cells", [
    { name: "--editor-table-cell-padding", value: "0.25rem 0.5rem", doc: "Inside each cell." },
    { name: "--editor-table-font-size", reads: "inherit", doc: "The cells' text size." },
    { name: "--editor-table-line-height", reads: "inherit", doc: "The cells' line height." },
    { name: "--editor-table-header-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "A header cell's fill." },
    { name: "--editor-table-header-weight", value: "600", doc: "A header cell's weight." },
  ]),
  group("Mentions", [
    { name: "--editor-mention-radius", reads: "max(0px, calc(var(--radius, 10px) - 6px))", doc: "A mention chip's corners." },
    { name: "--editor-mention-padding", value: "0 0.125em", doc: "Inside the chip." },
    {
      name: "--editor-mention-margin",
      value: "0px",
      doc: "Outside a person's chip at its sides; a negative margin lets the chip's fill reach past the text without moving it. A page's mention keeps none.",
    },
    { name: "--editor-mention-background", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "The chip's fill." },
    { name: "--editor-mention-color", reads: "inherit", doc: "The chip's text." },
    { name: "--editor-mention-weight", value: "500", doc: "The chip's weight." },
    { name: "--editor-mention-selected", reads: "color-mix(in oklab, var(--primary, #2563eb) 12%, transparent)", doc: "The chip's fill while selected." },
    { name: "--editor-mention-avatar-radius", value: "9999px", doc: "A person's picture's corners." },
    { name: "--editor-mention-prefix-opacity", value: "1", doc: "The @ before a name." },
  ]),
  group("States", [
    {
      name: "--editor-control-hover",
      reads: "var(--accent, light-dark(#f5f5f5, #2a2a2a))",
      doc: "A small control's fill under the pointer: a toggle's arrow, a code block's button, a contents entry.",
    },
    { name: "--editor-drop-color", reads: "oklch(from var(--editor-selected) l c h / calc(alpha * 3))", doc: "The line where a dragged block will land." },
  ]),
  group("Icons: one scale every part's icons take", [
    { name: "--editor-icon-size-xs", value: "0.625rem", doc: "A dropdown's chevron, quieter than the button's icon." },
    { name: "--editor-icon-size-sm", value: "0.875rem", doc: "Submenu chevrons, checks, and icons beside small text." },
    { name: "--editor-icon-size", value: "1rem", doc: "Menu rows, toolbar buttons, handles." },
    { name: "--editor-icon-size-lg", value: "1.25rem", doc: "A file's icon, a message box's buttons." },
  ]),
  group("Selection", [
    {
      name: "--editor-selected",
      value: "oklch(from var(--primary, oklch(0.205 0 0)) 0.62 max(c, 0.17) calc(h + clamp(0, (0.03 - c) * 1000, 1) * (255 - h)) / 16%)",
      doc: "The one tint on what is selected whole: blocks, an image, an equation, text while focus is in a menu. The drop line draws it at three times its alpha. By default it is --primary's hue at 16%, and blue where --primary is gray (the Neutral, Stone and Zinc bases), so a selection never reads as gray.",
    },
  ]),
  group("Popups: menus, popovers, the find bar, dialogs", [
    { name: "--editor-popup-radius", reads: "var(--radius)", doc: "A popup's corners." },
    { name: "--editor-popup-background", reads: "var(--popover)", doc: "A popup's fill." },
    { name: "--editor-popup-border", reads: "var(--border)", doc: "A popup's border color." },
    { name: "--editor-popup-border-width", value: "1px", doc: "A popup's border width." },
    { name: "--editor-popup-shadow", reads: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)", doc: "A popup's shadow." },
  ]),
  group("The formatting toolbar", [
    { name: "--editor-toolbar-radius", fallback: "--editor-popup-radius", doc: "The toolbar's corners." },
    { name: "--editor-toolbar-background", fallback: "--editor-popup-background", doc: "The toolbar's fill." },
    { name: "--editor-toolbar-border", fallback: "--editor-popup-border", doc: "The toolbar's border color." },
    { name: "--editor-toolbar-border-width", fallback: "--editor-popup-border-width", doc: "The toolbar's border width." },
    { name: "--editor-toolbar-shadow", fallback: "--editor-popup-shadow", doc: "The toolbar's shadow." },
    { name: "--editor-toolbar-padding", value: "0.25rem", doc: "Between the toolbar's edge and its buttons." },
    { name: "--editor-toolbar-gap", value: "0.125rem", doc: "Between the toolbar's buttons." },
  ]),
  group("Tooltips", [
    { name: "--editor-tooltip-radius", reads: "calc(var(--radius) - 2px)", doc: "A tooltip's corners." },
    { name: "--editor-tooltip-background", reads: "var(--foreground)", doc: "A tooltip's fill." },
    { name: "--editor-tooltip-foreground", reads: "var(--background)", doc: "A tooltip's text." },
    { name: "--editor-tooltip-shadow", reads: "0 0 #0000", doc: "A tooltip's shadow." },
    { name: "--editor-tooltip-padding-block", value: "0.375rem", doc: "Above and below a tooltip's text." },
    { name: "--editor-tooltip-padding-inline", value: "0.75rem", doc: "Either side of a tooltip's text." },
    { name: "--editor-tooltip-font-size", value: "0.75rem", doc: "A tooltip's text size." },
    { name: "--editor-tooltip-font-weight", value: "400", doc: "A tooltip's text weight." },
    { name: "--editor-tooltip-line-height", value: "calc(1 / 0.75)", doc: "A tooltip's line height." },
    { name: "--editor-tooltip-gap", value: "0.375rem", doc: "From a tooltip's label to its keys." },
    { name: "--editor-tooltip-offset", value: "0.375rem", doc: "From a tooltip to what it points at." },
    { name: "--editor-tooltip-duration", value: "150ms", doc: "How long a tooltip takes to fade in." },
  ]),
  group("Menu rows", [
    { name: "--editor-menu-font-weight", value: "400", doc: "A menu's text weight." },
    { name: "--editor-menu-item-radius", reads: "calc(var(--radius) - 2px)", doc: "A row's corners." },
    { name: "--editor-menu-item-highlight", reads: "var(--accent)", doc: "The highlighted row's fill." },
    { name: "--editor-menu-item-highlight-foreground", reads: "var(--accent-foreground)", doc: "The highlighted row's text." },
    { name: "--editor-menu-item-line-height", value: "1.25rem", doc: "A row's line height." },
    { name: "--editor-menu-label-color", reads: "var(--muted-foreground)", doc: "A group's heading." },
    { name: "--editor-menu-label-font-size", value: "0.75rem", doc: "A heading's size." },
    { name: "--editor-menu-label-font-weight", value: "500", doc: "A heading's weight." },
    { name: "--editor-menu-label-line-height", value: "1.2", doc: "A heading's line height." },
    { name: "--editor-menu-label-padding", value: "0.375rem 0.5rem 0.25rem", doc: "Around a heading." },
    { name: "--editor-menu-separator", reads: "var(--border)", doc: "The line between a menu's groups." },
    { name: "--editor-menu-separator-width", value: "1px", doc: "The line's thickness." },
    { name: "--editor-menu-separator-inset", value: "-0.25rem", doc: "How far in from the menu's sides the line stops; negative reaches past the rows." },
    { name: "--editor-menu-icon-color", reads: "var(--muted-foreground)", doc: "A row's icon." },
    { name: "--editor-menu-icon-size", fallback: "--editor-icon-size", doc: "A row's icon box." },
    { name: "--editor-menu-muted", reads: "var(--muted-foreground)", doc: "A row's quiet text: a description, a detail." },
    { name: "--editor-menu-shortcut-color", reads: "var(--muted-foreground)", doc: "A row's shortcut keys." },
    { name: "--editor-menu-shortcut-font-size", value: "0.75rem", doc: "A row's shortcut keys' size, and its Markdown's." },
    { name: "--editor-menu-shortcut-weight", value: "400", doc: "A row's shortcut keys' weight." },
    { name: "--editor-menu-shortcut-tracking", value: "0.1em", doc: "Between a row's shortcut keys." },
  ]),
  group("Menus and toolbars", [
    { name: "--editor-menu-width", value: "20rem", doc: "A menu's width." },
    { name: "--editor-menu-item-height", value: "1.75rem", doc: "A menu row's height." },
    { name: "--editor-menu-item-padding", value: "0.5rem", doc: "A menu row's inline padding." },
    { name: "--editor-menu-item-gap", value: "0.5rem", doc: "Between a menu row's icon, label and shortcut." },
    { name: "--editor-menu-item-font-size", value: "0.875rem", doc: "A menu row's text size." },
    { name: "--editor-menu-padding", value: "0.25rem", doc: "Between a menu's edge and its rows." },
    { name: "--editor-menu-padding-block", fallback: "--editor-menu-padding", doc: "Between a menu's edge and its rows, above and below." },
    { name: "--editor-menu-padding-inline", fallback: "--editor-menu-padding", doc: "Between a menu's edge and its rows, at the sides." },
    { name: "--editor-menu-trigger-gap", value: "4px", doc: "From a trigger's chip to its menu." },
    { name: "--editor-menu-trigger-shift", value: "0px", doc: "The menu's edge from the chip's; negative is further left." },
    { name: "--editor-menu-scroll-fade", value: "1rem", doc: "How far a long list's edges fade where there is more to scroll; `0px` for none." },
    {
      name: "--editor-menu-scroll-fade-mode",
      doc: "`edge`: each fade grows over the first stretch of scroll; `progress`: the two trade off along the whole scroll.",
    },
    { name: "--editor-menu-scroll-fade-curve", doc: "`linear` or `ease`." },
    { name: "--editor-menu-duration", value: "75ms", doc: "How long a menu takes to fade in; `0ms` opens it at once." },
    { name: "--editor-menu-typed-duration", value: "0ms", doc: "How long a menu opened by typing (`/`, `@`) takes to fade in; at once by default." },
    { name: "--editor-menu-easing", value: "ease-out", doc: "The curve a menu fades in on." },
    { name: "--editor-menu-enter-scale", value: "1", doc: "The scale a menu grows from as it fades in: `0.96`." },
    { name: "--editor-menu-origin", reads: "var(--transform-origin)", doc: "The point a menu grows from; by default the side it opens from." },
  ]),
  group("Pages", [
    { name: "--editor-page-content-width", value: "100%", doc: "The text column; the whole element until a style sets it." },
    { name: "--editor-page-wide-width", fallback: "--editor-page-content-width", doc: 'How wide a "wide" block is.' },
    { name: "--editor-page-gutter", value: "0px", doc: "The gutters at the page's edges." },
    { name: "--editor-page-block-gap", value: "0.375rem", doc: "The room between a page's blocks." },
    { name: "--editor-page-cover-height", value: "30vh", doc: "A cover's height." },
    { name: "--editor-page-header-padding", value: "80px", doc: "Without a cover, the room above the header's buttons." },
    { name: "--editor-page-icon-padding", fallback: "--editor-page-header-padding", doc: "The room above an icon without a cover." },
    { name: "--editor-page-inset", doc: "The page's inline inset, which the page sets and a table set to break out of the column adds to its own." },
  ]),
  group("The page's outline", [
    { name: "--editor-outline-line", reads: "var(--muted-foreground)", doc: "A heading's line in the outline beside the page." },
    { name: "--editor-outline-line-active", reads: "var(--foreground)", doc: "The line of the heading you are reading." },
  ]),
  group("Switches", [
    { name: "--editor-switch-track", reads: "var(--border)", doc: "A switch's track while off." },
    { name: "--editor-switch-checked", reads: "var(--primary)", doc: "A switch's track while on." },
  ]),
  group("Quiet buttons", [
    {
      name: "--editor-button-hover",
      reads: "var(--accent)",
      doc: "A quiet button's fill under the pointer, or while its menu is open: a toolbar's, the find bar's, a block's handle, the message box's.",
    },
    { name: "--editor-button-radius", reads: "calc(var(--radius) - 2px)", doc: "A quiet button's corners." },
  ]),
  group("Toolbar buttons", [
    { name: "--editor-toolbar-button-size", value: "1.75rem", doc: "A toolbar button's width and height." },
    { name: "--editor-toolbar-separator", reads: "var(--border)", doc: "The line between groups of buttons." },
    { name: "--editor-toolbar-button-color", reads: "currentColor", doc: "A button's icon and text." },
    { name: "--editor-toolbar-button-hover-foreground", reads: "currentColor", doc: "A button's icon under the pointer." },
    {
      name: "--editor-toolbar-button-active",
      reads: "color-mix(in oklab, var(--accent), var(--foreground) 6%)",
      doc: "The fill of a button whose mark or block is on.",
    },
    { name: "--editor-toolbar-button-active-foreground", reads: "var(--accent-foreground)", doc: "The icon of a button whose mark or block is on." },
    { name: "--editor-toolbar-button-duration", value: "150ms", doc: "How long a button's fill takes to change." },
  ]),
  group("Images, videos, files and embeds", [
    { name: "--editor-media-fill", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "Behind a video, an embed, or an image that didn't load." },
    {
      name: "--editor-media-placeholder-fill",
      reads: "var(--muted, light-dark(#f5f5f5, #262626))",
      doc: "An empty block's fill, and a frame while its file uploads.",
    },
    {
      name: "--editor-media-placeholder-hover",
      reads: "var(--accent, light-dark(#f5f5f5, #2a2a2a))",
      doc: "An empty block's fill under the pointer, or while its menu is open.",
    },
    {
      name: "--editor-media-placeholder-color",
      reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))",
      doc: "An empty block's text and icon, and an upload's progress.",
    },
    { name: "--editor-media-placeholder-radius", reads: "max(0px, calc(var(--radius, 10px) - 2px))", doc: "An empty block's corners." },
    { name: "--editor-bookmark-border", reads: "var(--border, light-dark(#e5e5e5, #2e2e2e))", doc: "A link's card: its border color." },
    { name: "--editor-bookmark-radius", reads: "max(0px, calc(var(--radius, 10px) - 2px))", doc: "A link's card: its corners." },
    { name: "--editor-media-caption-color", reads: "var(--muted-foreground, light-dark(#737373, #a3a3a3))", doc: "A caption, and a file's size." },
    { name: "--editor-media-error-color", reads: "var(--destructive, light-dark(#b91c1c, #f87171))", doc: "An upload that failed." },
    { name: "--editor-progress-track", reads: "var(--muted, light-dark(#f5f5f5, #262626))", doc: "The track behind an upload's progress." },
  ]),
  group("Tables", [
    { name: "--editor-table-width", value: "100%", doc: "As wide as the text, each column at least its width." },
    { name: "--editor-table-column-width", value: "100px", doc: "Each column's width until it is dragged." },
  ]),
  group("Tables' header row, which stays in view as the page scrolls", [
    { name: "--editor-table-sticky-top", value: "0px", doc: "How far below the top of the scrolling box it stays: room for an app's own bar." },
    { name: "--editor-table-header-offset", doc: "How far it is moved to stay in view, which the part sets." },
  ]),
  group("A diagram opened full screen", [{ name: "--editor-diagram-inset", value: "32px", doc: "The room around it." }]),
  group("A table of contents", [{ name: "--editor-toc-depth", doc: "An entry's heading depth, which the part sets." }]),
  group("Collaborators' carets and selections", [{ name: "--editor-collab-color", doc: "Each person's color, which the part sets." }]),
  group("The message box", [
    { name: "--editor-composer-max-height", value: "12rem", doc: "How tall it grows before it scrolls." },
    { name: "--editor-composer-radius", reads: "var(--radius)", doc: "The box's corners." },
    { name: "--editor-composer-background", reads: "var(--background)", doc: "The box's fill." },
    { name: "--editor-composer-border", reads: "var(--input)", doc: "The box's border color." },
    { name: "--editor-composer-border-width", value: "1px", doc: "The box's border width." },
    { name: "--editor-composer-shadow", reads: "0 0 #0000", doc: "The box's shadow." },
    { name: "--editor-composer-focus-border", reads: "var(--ring)", doc: "The border while the box has focus." },
    { name: "--editor-composer-focus-shadow", reads: "0 0 #0000", doc: "The shadow while the box has focus." },
    { name: "--editor-composer-padding", value: "0.75rem", doc: "Between the box's edge and its text and buttons." },
    { name: "--editor-composer-gap", value: "0.5rem", doc: "Between the text and the row of buttons." },
    { name: "--editor-composer-content-padding", value: "0.25rem", doc: "Either side of the text." },
    { name: "--editor-composer-button-size", value: "2rem", doc: "The buttons' height: attach, send, stop." },
    { name: "--editor-composer-button-radius", reads: "calc(infinity*1px)", doc: "The buttons' corners." },
    {
      name: "--editor-composer-send-radius",
      fallback: "--editor-composer-button-radius",
      doc: "Send's and Stop's corners, when they differ from the other buttons'.",
    },
    { name: "--editor-composer-send-background", reads: "var(--primary)", doc: "The send button's fill." },
    { name: "--editor-composer-send-foreground", reads: "var(--primary-foreground)", doc: "The send button's icon." },
  ]),
  group("Code's colors, by kind of token (@editor-components/code-highlights)", [
    { name: "--editor-code-text", value: "currentColor", doc: "Code that is none of the kinds below." },
    { name: "--editor-code-comment", value: "#737373", doc: "Comments." },
    { name: "--editor-code-comment-font-style", doc: "Comments' font style, such as `italic`. Without it, the code's own." },
    { name: "--editor-code-keyword", value: "light-dark(#d32a61, #ff678d)", doc: "Keywords: `const`, `if`, `return`." },
    { name: "--editor-code-operator", value: "#08c0ef", doc: "Operators: `=`, `+`, `=>`." },
    { name: "--editor-code-punctuation", value: "#636363", doc: "Brackets, commas and semicolons." },
    { name: "--editor-code-string", value: "light-dark(#199f43, #5ecc71)", doc: "Strings." },
    { name: "--editor-code-regex", value: "light-dark(#17a5af, #64d1db)", doc: "Regular expressions." },
    { name: "--editor-code-number", value: "light-dark(#1ca1c7, #68cdf2)", doc: "Numbers." },
    { name: "--editor-code-constant", value: "light-dark(#d5a910, #ffd452)", doc: "Constants: `true`, `null`, and names in capitals." },
    { name: "--editor-code-function", value: "light-dark(#693acf, #9d6afb)", doc: "Functions where they are called or defined." },
    { name: "--editor-code-type", value: "light-dark(#a631be, #d568ea)", doc: "Types." },
    { name: "--editor-code-class", doc: "A class where one is named or made: `class Foo`, `new Foo`. Without it, the type's color." },
    { name: "--editor-code-variable", value: "light-dark(#d47628, #ffa359)", doc: "Variables." },
    { name: "--editor-code-property", value: "light-dark(#d47628, #ffa359)", doc: "Properties: the `b` in `a.b`." },
    { name: "--editor-code-attribute", value: "light-dark(#18a46c, #60d199)", doc: "Attributes in markup." },
    { name: "--editor-code-tag", value: "light-dark(#d5512f, #ff855e)", doc: "Tags in markup." },
  ]),
  group("Set by the parts as they run, not themed", [
    { name: "--editor-code-theme-background", doc: "A highlighter theme's background." },
    { name: "--editor-code-theme-foreground", doc: "A highlighter theme's text color." },
    { name: "--editor-media-width", doc: "An image's or embed's frame, from the block." },
    { name: "--editor-media-height", doc: "An image's or embed's height, from the block." },
    { name: "--editor-media-aspect", doc: "An image's or embed's aspect ratio, from the block." },
    { name: "--editor-column-width", doc: "A column's share of its row." },
    { name: "--editor-column-preview-width", fallback: "--editor-column-width", doc: "Its share while a resize previews it." },
    { name: "--editor-fade", doc: "A scrolling row's mask (`editor-scroll-fade`)." },
    { name: "--editor-fade-start", doc: "How far the mask fades at the row's start." },
    { name: "--editor-fade-end", doc: "How far the mask fades at the row's end." },
  ]),
];

/** Every token, in groups, in the order tokens.css sets them. */
export const tokenGroups: readonly TokenGroup[] = groups;

type Declared = (typeof groups)[number] extends TokenGroup<infer Name> ? Name : never;
/** An --editor-* token. */
export type EditorToken = Declared;

/** Every token. */
export const editorTokens: ReadonlySet<string> = new Set<string>(groups.flatMap((group) => group.tokens.map((token) => token.name)));

/** Whether `name` is a token. */
export const isEditorToken = (name: string): name is EditorToken => editorTokens.has(name);
