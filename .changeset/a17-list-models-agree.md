---
"@editor-components/extensions": patch
"@editor-components/review": patch
---

Lists behave the same in either model. Tab under a paragraph nests in a page with a title. In nested lists, `1. ` or `- ` in an item changes only that item. Typed at the head of an item, `# `, a code fence, `" `, `---` and `[] ` turn the item into that block, as Turn into does. Tab after a list puts the block under its last item, and Shift+Tab takes a later line out of its item.

`@editor-components/review`: in the suggest mode, Tab doesn't nest a line under a block suggested for deletion.
