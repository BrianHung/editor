/**
 * The cascade layers the editor's stylesheets (tokens.css, the registry's) are in, weakest first, in three tiers:
 *
 * - base: the tokens and the text (`tokens`, `base`);
 * - blocks: each package's blocks, then the looks (`styles`). Packages whose rules meet on the same
 *   element are in the order the registry's editor.css has them in, so the later one still wins: a selected
 *   block's corners (block-selection) give way to a callout's own (extensions), and media's rules
 *   to embed's;
 * - state: what the editor's state says of a block, whatever it looks like: folded away, selected
 *   as a block. Last, so no block's or look's own `display` or tint can undo it. A package puts
 *   such a rule in `editor-components.state`, beside its own layer; a look restyles a state
 *   through its tokens (`--editor-selected`), never by overriding the rule.
 *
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
  "state",
] as const;
