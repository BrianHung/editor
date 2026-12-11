---
"@editor-components/extensions": minor
---

`defineTypography` has three more groups, off unless asked for, as Notion has none of them: `guillemets` (`<<` «, `>>` »), `multiplication` (`2x3` 2×3 and `4 x 4` 4 × 4, only between numbers: never in a word such as `a2x3`, nor a hex number such as `0x1F`; after Han, kana or Hangul a number is a word of its own) and `superscripts` (`^2` ², `^3` ³). `defineTypography({ guillemets: true, multiplication: true, superscripts: true })`. Like the rest, Backspace right after takes one back, and none runs in code or while an IME composes.
