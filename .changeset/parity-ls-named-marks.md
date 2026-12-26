---
"@editor-components/extensions": minor
---

Breaking: `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrike`, `toggleCode`, `toggleSuperscript`, `toggleSubscript`, `toggleBulletList`, `toggleOrderedList` and `toggleBlockquote` are named commands with their keys, so a host moves one with `.bind(keys)` (`toggleStrike.bind(["Mod-Shift-x"])`) and a hint reads its keys with `keysOf(state, toggleBold)`. `defineBold` and `defineItalic` take `delimiters`, what typed around text makes the mark: `defineBold({ delimiters: ["**", "*"] })` with `defineItalic({ delimiters: ["_"] })` is `*bold*` and `_italic_`, as chat apps write them.
