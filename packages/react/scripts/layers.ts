/**
 * The cascade layers the editor's stylesheets (tokens.css, the registry's) are in, weakest first:
 *
 * - `tokens`: the component tokens;
 * - `base`: the text and each package's blocks, in the order the registry's editor.css has them;
 * - `styles`: the looks;
 * - `state`: what the editor's state says of a block, whatever it looks like: folded away, selected
 *   as a block. Last, so no block's or look's own `display` or tint can undo it. A look restyles a
 *   state through its tokens (`--editor-selected`), never by overriding the rule.
 *
 * Every stylesheet opens by declaring this order (`scripts/check-css.mjs` holds it to this list), so
 * the cascade is the same whichever file an app imports first.
 */
export const LAYERS = ["tokens", "base", "styles", "state"] as const;
