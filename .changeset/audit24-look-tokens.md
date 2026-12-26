---
"@editor-components/react": minor
"@editor-components/extensions": minor
"@editor-components/code-block": minor
"@editor-components/mentions": minor
"@editor-components/autocomplete": minor
"@editor-components/table": minor
"@editor-components/message": minor
---

The Notion, Linear, Slack, Claude and ChatGPT looks are tokens alone: each sets `--editor-*` custom properties on its `.style-<id>` root and nothing else, and `check-css` refuses any other rule in a look. What they drew through private selectors is now a token every look can set, drawing as before while unset: heading levels, the room between blocks, quote bars, code borders and headers, boxed bullets, to-do geometry, page and date mentions, the `@` query, table text, and the selection under a comment being written. Menus, the message box and the comment popover take tokens of their own by name (`--editor-people-menu-item-height`, `--editor-composer-h1-size`).
