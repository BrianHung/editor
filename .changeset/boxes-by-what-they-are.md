---
"@editor-components/react": minor
---

content.css tells a top-level block's sides by what it is, not by one package's attribute. A line of text pads its text by `--editor-block-padding-inline`; a box (`pre`, `blockquote`, `aside`, `hr`, `figure`: code, a quote, a callout, a divider, a picture, an embed) keeps `--editor-box-margin-inline` outside its edges, which falls back to the text's, so its edges line up with the text as Notion's do; and a table (a `table`, the element around one, or around that) takes neither, whichever package drew it, so a prosemirror-tables `.tableWrapper` is no longer inset. Set `--editor-box-margin-inline: 0px` for boxes that span the column. A picture's figure is now inset by margin rather than padding; the picture stays where it was.
