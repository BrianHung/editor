---
"@editor-components/extensions": patch
"@editor-components/media": patch
"@editor-components/embed": patch
"@editor-components/page": patch
"@editor-components/react": patch
"@editor-components/toc": patch
---

Keys at a block's edge:

- Shift+Enter and ⌘Enter do nothing over a selected divider or selected blocks, as other stray keys don't, where they replaced them with a line break.
- Enter at the start of a toggle heading, or of a toggle list's summary, puts an empty line above the toggle; the summary keeps its text and its fold. Before, a toggle heading's title went into its body, hidden when folded, and a toggle list's fold stayed on the new empty item.
- Enter at the start of a to-do puts an empty to-do above it, and the to-do keeps its tick.
- Enter on an empty line in an item's body, with lines after it, starts another line, keeping the item whole, where it split the item.
- Shift+Tab on an item at the top of a flat list in a quote, callout or cell leaves it where it is.
- `---` makes a divider only on a line of its own, and a web address typed after a line break becomes a link.
- The page title: Backspace at the start of a page's only block joins it to the title, leaving an empty line, where it did nothing; Delete at the title's end joins text the same way, and moves the cursor into a line the title can't hold, where it selected the line for the next Delete to erase.

Pasting and copying:

- A pasted to-do keeps the blocks under it (nested to-dos, later paragraphs), after it. A list that starts with a to-do makes no empty bullet: the items after the to-dos are a list of their own.
- Google Docs code keeps its indentation and the line breaks inside a line. Text both underlined and struck out (`text-decoration: underline line-through`) keeps both marks.
- Copied to-dos keep their block attributes (a block color), and a flat list's folded toggle pastes back folded.
- A bookmark with a picture copies and pastes as a bookmark: the image's `figure` rule leaves another block's figure alone.
- A file with no name reads back from HTML with no name, not its address.

Markdown:

- Flat lists keep numbering that starts again, written with the other delimiter (`1)`) as nested lists do, and a tight list first in a quote writes no empty quote line.
- An image's alt no longer gains a backslash on each round trip, a title holding a backslash keeps the image, and a file of no bytes keeps its size.

Media, embeds and the rest:

- `insertMedia`, a pasted media link and `insertTableOfContents` put their block in an empty list item, after its line, where they failed or went above the list.
- A file pasted or dropped on a selected block goes after it, and an upload goes in by `placeMedia`, so one that ends the page leaves a line below it.
- A source that doesn't load is measured once per editor, not again on each keystroke in its caption.
- Bookmark lookups: a later bookmark of a link already looked up is looked up too, and a lookup that rejects is tried again by the next bookmark of the link. A link `fetchBookmark` returns `null` for gets an empty title, as the schema says of one looked up in vain, where it kept none.
- `setPageAttrs` fails, dry run and all, on a value the page can't take, where it threw.
- `Editor.Static` draws a new document whose doc node's attributes (a page's settings) changed.
- The block actions read whole blocks selected as such (a block selection's) as those blocks: Delete over an item's first paragraph and a child no longer deletes the item's other children, and ⌘D on every item of a list copies the items into the list.
