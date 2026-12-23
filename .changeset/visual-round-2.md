---
"@editor-components/react": minor
"@editor-components/mentions": patch
"@editor-components/media": patch
"@editor-components/block-selection": patch
"@editor-components/code-block": patch
"@editor-components/embed": patch
"@editor-components/extensions": patch
"@editor-components/math": patch
"@editor-components/table-of-contents": patch
---

One theme, fewer tokens: `--editor-hover` is the one hover and highlight fill (menus, toolbars, a block's buttons, files, bookmarks, toggles) and `--editor-selected` the one tint on what is selected whole (blocks, media, equations, an inactive selection); the part tokens they replace now fall back to them instead of having their own defaults. Icons take one scale, `--editor-icon-size-sm`, `--editor-icon-size` and `--editor-icon-size-lg`, which the toolbar, menu, handle, send, button, file and language-check icon tokens fall back to. Avatars are a quiet circle by default. A mention chip longer than its line is cut short with an ellipsis. An empty media block's icon is `--editor-icon-size-lg`.

Menu rows are one line by default, Notion's density: a bare icon, the label and the shortcut. `--editor-menu-description-display` is now `none` (set `block` or `inline` to show descriptions; the Notion style does), `--editor-menu-icon-size` falls back to `--editor-icon-size` with a transparent tile, and a suggestion's detail (a team, a date) has its own `--editor-menu-detail-display`. Icons are lighter: `--editor-icon-weight` (0.25px) sets how much outlined symbols are emboldened, and `--editor-icon-size-xs` sizes a dropdown's chevron.
