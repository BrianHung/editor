---
"@editor-components/code-block": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `useCodeLanguageMenu().close` takes `close({ focus })`, and `normalizeLanguage` and `languageLabel` are `normalizeCodeLanguage` and `codeLanguageLabel`. A language keeps no character a fence can't hold (a backtick, a brace); code from VS Code pasted over select-all or a selected block goes in rather than throwing; ↓ on captioned code goes into the caption; the header's buttons skip their action when the app's `onClick` prevents it.
