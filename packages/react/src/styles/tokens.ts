/*
 * The editor's own variables, beside shadcn/ui's: the few things a document has that shadcn has no word
 * for (its text size, the gap between blocks, the page's column, the selection, a comment's highlight
 * and a suggestion's text, code's colors), and
 * the values a part sets as it runs. Everything else is a class in the component you own, reading
 * shadcn's variables (--background, --popover, --border, --ring, --radius), so the editor takes your
 * shadcn theme. tokens.css (the defaults)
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
  /** Its default under `.dark`, shadcn/ui's dark theme, where that differs from `value`. */
  readonly dark?: string;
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
    { name: "--editor-font-size", value: "1rem", doc: "The text's size; headings scale from it." },
    { name: "--editor-line-height", value: "1.5", doc: "The text's line height." },
  ]),
  group("Spacing", [{ name: "--editor-block-gap", value: "0.125rem", doc: "Between one block and the next." }]),
  group("Pages", [
    { name: "--editor-page-content-width", value: "100%", doc: "The text column; the whole element until a style sets it." },
    { name: "--editor-page-wide-width", fallback: "--editor-page-content-width", doc: 'How wide a "wide" block is.' },
    { name: "--editor-page-gutter", value: "0px", doc: "The gutters at the page's edges." },
  ]),
  group("Selection", [
    {
      name: "--editor-selected",
      value: "oklch(from var(--primary, oklch(0.205 0 0)) 0.62 max(c, 0.17) calc(h + clamp(0, (0.03 - c) * 1000, 1) * (255 - h)) / 16%)",
      doc: "The one tint on what is selected whole: blocks, an image, an equation, text while focus is in a menu. The drop line draws it at three times its alpha. By default it is --primary's hue at 16%, and blue where --primary is gray (the Neutral, Stone and Zinc bases), so a selection never reads as gray.",
    },
  ]),
  group("Comments and suggestions", [
    {
      name: "--editor-comment",
      value: "oklch(0.905 0.182 98.111 / 40%)",
      dark: "oklch(0.795 0.184 86.047 / 25%)",
      doc: "The highlight on text a comment is on.",
    },
    {
      name: "--editor-inserted",
      value: "oklch(0.527 0.154 150.069)",
      dark: "oklch(0.792 0.209 151.711)",
      doc: "Text a suggestion inserts; what it deletes reads --destructive.",
    },
  ]),
  group("Code's colors, by kind of token (@editor-components/code-highlights)", [
    { name: "--editor-code-text", value: "currentColor", doc: "Code that is none of the kinds below." },
    { name: "--editor-code-comment", value: "#737373", doc: "Comments." },
    { name: "--editor-code-comment-font-style", doc: "Comments' font style, such as `italic`. Without it, the code's own." },
    { name: "--editor-code-keyword", value: "#d32a61", dark: "#ff678d", doc: "Keywords: `const`, `if`, `return`." },
    { name: "--editor-code-operator", value: "#08c0ef", doc: "Operators: `=`, `+`, `=>`." },
    { name: "--editor-code-punctuation", value: "#636363", doc: "Brackets, commas and semicolons." },
    { name: "--editor-code-string", value: "#199f43", dark: "#5ecc71", doc: "Strings." },
    { name: "--editor-code-regex", value: "#17a5af", dark: "#64d1db", doc: "Regular expressions." },
    { name: "--editor-code-number", value: "#1ca1c7", dark: "#68cdf2", doc: "Numbers." },
    { name: "--editor-code-constant", value: "#d5a910", dark: "#ffd452", doc: "Constants: `true`, `null`, and names in capitals." },
    { name: "--editor-code-function", value: "#693acf", dark: "#9d6afb", doc: "Functions where they are called or defined." },
    { name: "--editor-code-type", value: "#a631be", dark: "#d568ea", doc: "Types." },
    { name: "--editor-code-class", doc: "A class where one is named or made: `class Foo`, `new Foo`. Without it, the type's color." },
    { name: "--editor-code-variable", value: "#d47628", dark: "#ffa359", doc: "Variables." },
    { name: "--editor-code-property", value: "#d47628", dark: "#ffa359", doc: "Properties: the `b` in `a.b`." },
    { name: "--editor-code-attribute", value: "#18a46c", dark: "#60d199", doc: "Attributes in markup." },
    { name: "--editor-code-tag", value: "#d5512f", dark: "#ff855e", doc: "Tags in markup." },
  ]),
  group("The table of contents (@editor-components/table-of-contents)", [
    { name: "--editor-toc-depth", doc: "An entry's heading depth, which the part sets, for a style to indent it by." },
  ]),
  group("Set by the parts as they run, not themed", [
    { name: "--editor-table-sticky-top", value: "0px", doc: "How far below the top of the scrolling box it stays: room for an app's own bar." },
    { name: "--editor-table-header-offset", doc: "How far it is moved to stay in view, which the part sets." },
    { name: "--editor-collab-color", doc: "Each person's color, which the part sets." },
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
    { name: "--editor-page-inset", doc: "Read only: the text column's distance from a page's edge, for a block that reaches it." },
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
