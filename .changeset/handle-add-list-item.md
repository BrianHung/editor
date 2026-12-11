---
"@editor-components/extensions": minor
"@editor-components/react": patch
---

The block handle's + beside a list item adds another item of the list below it (⌥ above), as Notion's does, where it did nothing before; beside a to-do or a flat list's item, another of its kind, unticked. The new command is `addBlock(pos, { above })` in `@editor-components/extensions/block-actions`: beside anything else it adds a paragraph, as before.
