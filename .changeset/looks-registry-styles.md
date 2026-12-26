---
"@editor-components/react": minor
"@editor-components/extensions": minor
"@editor-components/code-block": minor
"@editor-components/media": minor
"@editor-components/embed": minor
"@editor-components/math": minor
"@editor-components/mentions": minor
"@editor-components/columns": minor
"@editor-components/table-of-contents": minor
"@editor-components/mermaid": minor
"@editor-components/autocomplete": minor
"@editor-components/collaboration": minor
"@editor-components/block-selection": minor
"@editor-components/comments": minor
"@editor-components/message": minor
"@editor-components/page": minor
"@editor-components/review": minor
"@editor-components/table": minor
---

Breaking (see `docs/api-freeze.md`, "Tokens as shadcn's, looks as registry styles"): the tokens are shadcn/ui's variables and 39 of the editor's own, from 273; `--editor-font` and `--editor-font-mono` are `--font-sans` and `--font-mono`. The packages' stylesheets keep only what the editor needs to work, and `block-selection`, `comments`, `message`, `page`, `review` and `table` ship none; how the text looks is the registry's `editor.css`. `theme.css` maps the editor's variables into Tailwind's theme (`bg-editor-selection`, `text-editor`, `max-w-editor-page`), and `editor-menu-scroll-fade` takes its length as `editor-menu-scroll-fade-<n>`.
