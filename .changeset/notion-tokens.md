---
"@editor-components/react": minor
---

`content.css` reads a token for each of the spacings and looks the Notion style used to set with its own rules, each defaulting to what it drew, so `styles/notion.css` reaches Notion's page by setting tokens and another style can reach the same values:

- Blocks: every top-level block but a table keeps `--editor-block-padding-inline` at its sides; a box (code, a quote, a callout) keeps it and `--editor-block-padding-block` outside it, and a table's block the latter above and below. Headings: `--editor-heading-line-height`, the room above each, `--editor-h1-margin-start` to `-h3-` (h4 to h6 take h3's), and a top-level heading's room above its text, `--editor-h1-padding-start` to `-h3-`. A toggle heading's heading pads below as a line block does.
- Lists: `--editor-list-item-padding-block` around each line of an item and a flat item's marker, and `--editor-list-run-padding` at the ends of a run of lists and to-dos; a to-do at the top level pads by `--editor-checklist-padding-block` (to `--editor-block-padding-block`, as before). A toggle's arrow in a list sits on its line past that padding.
- Code: inline, `--editor-code-inline-padding`, `-radius` and `-line-height`; a block, `--editor-code-block-padding-block` and `-inline`, `-radius`, `-background` and `--editor-code-tab-size`; its header, `--editor-code-header-inset`, `-gap`, `-space` (0px sets it in the block's padding) and `-active-foreground`, for a hovered or pressed button.
- `--editor-quote-padding`; the divider's `--editor-divider-margin-block`, and at the top level `--editor-block-padding-inline` at its sides; callouts' `--editor-callout-padding`, `-gap`, `-border`, `-radius`, `-background`, `-body-padding` and the icon's `-icon-size`, `-icon-font-size` and `-icon-offset-y`; links' `--editor-link-opacity` and `--editor-link-underline-thickness`.
- The `/`, `@` or `:` being typed and its hint, as one chip: `--editor-autocomplete-query-background`, `-padding` and `-radius`, and `--editor-autocomplete-placeholder-color`.

In the Notion style, a heading in a list no longer has 1.4em above it, a to-do inside another block has no gap past its box's own room, two boxes in a row on a page are 16px apart, not 24 (outside a page, their margins meet at 8), a divider's 6px either side is margin, and headings and code follow Small text.
