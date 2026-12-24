/* Generated from tokens.ts by `npm run gen:tokens -w @editor-components/react`; edit that file, not this one. */
import * as stylex from "@stylexjs/stylex";

/** The editor's tokens for StyleX, named as in tokens.css: `color: tokens["--editor-foreground"]`. */
export const tokens = stylex.defineVars({
  "--editor-font-size": "1rem",
  "--editor-line-height": "1.5",
  "--editor-block-gap": "0.125rem",
  "--editor-page-content-width": "100%",
  "--editor-page-gutter": "0px",
  "--editor-selected": "oklch(from var(--primary, oklch(0.205 0 0)) 0.62 max(c, 0.17) calc(h + clamp(0, (0.03 - c) * 1000, 1) * (255 - h)) / 16%)",
  "--editor-code-text": "currentColor",
  "--editor-code-comment": "#737373",
  "--editor-code-keyword": "light-dark(#d32a61, #ff678d)",
  "--editor-code-operator": "#08c0ef",
  "--editor-code-punctuation": "#636363",
  "--editor-code-string": "light-dark(#199f43, #5ecc71)",
  "--editor-code-regex": "light-dark(#17a5af, #64d1db)",
  "--editor-code-number": "light-dark(#1ca1c7, #68cdf2)",
  "--editor-code-constant": "light-dark(#d5a910, #ffd452)",
  "--editor-code-function": "light-dark(#693acf, #9d6afb)",
  "--editor-code-type": "light-dark(#a631be, #d568ea)",
  "--editor-code-variable": "light-dark(#d47628, #ffa359)",
  "--editor-code-property": "light-dark(#d47628, #ffa359)",
  "--editor-code-attribute": "light-dark(#18a46c, #60d199)",
  "--editor-code-tag": "light-dark(#d5512f, #ff855e)",
  "--editor-table-sticky-top": "0px",
});
