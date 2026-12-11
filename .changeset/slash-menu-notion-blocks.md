---
"@editor-components/react": minor
"@editor-components/extensions": minor
---

The `/` menu offers Notion's blocks and behaves as its menu does:

- It closes once two characters past the last match find nothing, leaving the text, instead of showing "No results" for as long as you type.
- `basicBlocks` adds Heading 4 and Toggle list, and Turn into offers Heading 4. `defineHeading` offers four levels by default (`#### `, ⌘⌥4), as Notion does.
- `definePage` includes callouts, videos and embeds, so their rows show in the page editor; `PageEditor` mounts `VideoControls` and `EmbedControls`, and `definePage({ videos })` takes the video upload.
- Each row shows the Markdown that makes its block (`#`, `-`, `[]`, `"`, ` ``` `) at its end, as Notion does: `SlashItem.markdown`, drawn while `--editor-menu-markdown-display` (a new token, `block` by default) shows it. The Linear style hides it, showing keys instead.
