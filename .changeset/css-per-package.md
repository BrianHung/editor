---
"@editor-components/react": minor
"@editor-components/autocomplete": minor
"@editor-components/block-selection": minor
"@editor-components/code-block": minor
"@editor-components/collaboration": minor
"@editor-components/columns": minor
"@editor-components/comments": minor
"@editor-components/embed": minor
"@editor-components/extensions": minor
"@editor-components/math": minor
"@editor-components/media": minor
"@editor-components/mentions": minor
"@editor-components/mermaid": minor
"@editor-components/page": minor
"@editor-components/review": minor
"@editor-components/table": minor
"@editor-components/toc": minor
---

Breaking: CSS per package, in cascade layers. Each package that draws something ships its own stylesheet, `@editor-components/<package>/styles.css` (autocomplete, block-selection, code-block, collaboration, columns, comments, embed, extensions, math, media, mentions, mermaid, page, review, table, toc), and `@editor-components/react/base.css` styles the text: paragraphs, headings, lists, quotes, code, dividers, links, tables and the selection. Tables are prosemirror-tables' schema, so `base.css` draws their cells, borders, header cells and column resize handle, for an app that uses prosemirror-tables without `@editor-components/table`; the table package's `styles.css` adds its scroll area, a page's breakout, the sticky header row and a resize being previewed. Import `tokens.css`, `base.css` and the `styles.css` of each package you install; `@editor-components/react/content.css` is still every package's styles in one file, written from the parts.

Every rule, tokens and styles included, is in a layer under `editor-components` (`editor-components.tokens`, `editor-components.base`, `editor-components.<package>`, `editor-components.styles`), and each file declares their order first, so CSS of yours that isn't in a layer wins at any specificity and the files stack the same in any import order. With Tailwind, import them after `tailwindcss`.

Breaking, for anyone importing what moved:
- `@editor-components/react/content.css` no longer means "the text": import `base.css` and the packages' `styles.css` for only what you use, or keep `content.css` for all of it.
- The rules for flat lists, to-dos, toggles, callouts, highlights, placeholders, the gap cursor, the drop indicator, focus mode and invisible characters are in `@editor-components/extensions/styles.css`; code blocks' header, line numbers, caption and preview in `@editor-components/code-block/styles.css`; a table's scroll area and sticky header, media, embeds, equations, mentions, columns, pages, the table of contents, comments, suggestions, collaboration carets, selected blocks and the autocomplete query each in their package's.
- An unlayered rule of yours now beats the editor's where it used to lose on specificity. That includes `::selection`: an unlayered one wins over `--editor-selection-background` and over hiding the selection while a node is selected. Put a page-wide `::selection` in a layer (Tailwind's `base`) to keep the editor's.
- Every rule on the text selects `[data-slot="editor-content"]:not([data-unstyled])`, so `<Editor.Content unstyled>` takes none of it. A rule of yours that overrode one in a look (`.style-<name> …`) still wins: the looks add no specificity for it.
