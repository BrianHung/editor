/**
 * The cascade layers every stylesheet the packages ship is in, weakest first: the tokens, the text,
 * each package's styles, then the looks. Packages whose rules meet on the same element are in the
 * order content.css had them in, so the later one still wins: a selected block's tint
 * (block-selection) gives way to a callout's own corners (extensions), and media's rules to embed's.
 * Every stylesheet opens by declaring this order (`scripts/check-css.mjs` holds it to this list), so
 * the cascade is the same whichever file an app imports first.
 */
export const LAYERS = [
  "tokens",
  "base",
  "table-of-contents",
  "block-selection",
  "autocomplete",
  "extensions",
  "code-block",
  "mermaid",
  "collaboration",
  "mentions",
  "page",
  "table",
  "math",
  "media",
  "embed",
  "columns",
  "comments",
  "review",
  "message",
  "styles",
] as const;
