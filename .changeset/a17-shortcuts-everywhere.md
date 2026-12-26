---
"@editor-components/extensions": minor
"@editor-components/code-block": patch
---

Every block shortcut (`# `, `- `, `1. `, `[] `, `> `, `" `, ```` ``` ````, `---`) works on any line its block can be made from: a list item's line, a nested item's, a to-do's, a toggle's. Where a feature's rule can't change the line in place, it falls back to the block type's "Turn into", through the new `turnIntoRule` (`@editor-components/extensions/block-types`), an input rule at low precedence for a block extension of your own.
