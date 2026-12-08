---
"@editor-components/react": patch
---

`--editor-menu-padding` is split into `--editor-menu-padding-block` and `--editor-menu-padding-inline`, so the places that compute with it (the language menu's search and empty row, the autocomplete's separators and empty row, the block menu's search) read the one axis they mean, and a menu padded only above and below is valid everywhere. `--editor-menu-people-width` is gone: `MentionMenu` is as wide as `--editor-menu-width`, which a style sets for the `@` menu on `[data-menu="people"]`, the same token its own autocomplete `@` menu reads.
