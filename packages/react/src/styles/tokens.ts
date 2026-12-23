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
    { name: "--editor-list-marker-width", fallback: "--editor-list-indent", doc: "The box a flat list's marker is centered in." },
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
  group("Menus and toolbars", [
    { name: "--editor-menu-width", value: "20rem", doc: "A menu's width." },
    { name: "--editor-menu-item-height", value: "1.75rem", doc: "A menu row's height." },
    { name: "--editor-menu-item-padding", value: "0.5rem", doc: "A menu row's inline padding." },
    { name: "--editor-menu-item-gap", value: "0.5rem", doc: "Between a menu row's icon, label and shortcut." },
    { name: "--editor-menu-item-font-size", value: "0.875rem", doc: "A menu row's text size." },
    { name: "--editor-menu-padding", value: "0.25rem", doc: "Between a menu's edge and its rows." },
    { name: "--editor-menu-trigger-gap", value: "4px", doc: "From a trigger's chip to its menu." },
    { name: "--editor-menu-trigger-shift", value: "0px", doc: "The menu's edge from the chip's; negative is further left." },
    { name: "--editor-menu-scroll-fade", value: "1rem", doc: "How far a long list's edges fade where there is more to scroll; `0px` for none." },
    {
      name: "--editor-menu-scroll-fade-mode",
      doc: "`edge`: each fade grows over the first stretch of scroll; `progress`: the two trade off along the whole scroll.",
    },
    { name: "--editor-menu-scroll-fade-curve", doc: "`linear` or `ease`." },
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
  group("Toolbars", [{ name: "--editor-toolbar-button-size", value: "1.75rem", doc: "A toolbar button's width and height." }]),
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
  group("The message box", [{ name: "--editor-composer-max-height", value: "12rem", doc: "How tall it grows before it scrolls." }]),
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
