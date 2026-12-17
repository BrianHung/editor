---
"@editor-components/toolbar": minor
"@editor-components/extensions": minor
"@editor-components/react": patch
---

Breaking (pre-release, see `docs/api-freeze.md` "Registry on shadcn primitives"): `Toolbar.Button`'s `command` is optional, so a menu's trigger joins the toolbar's arrow keys through it. The color extension keeps the colors picked lately in each editor's state: `rememberColor`, `recentColorsOf`, `applyLastColor` and `PickedColor`. New token `--editor-toolbar-font-weight`. The registry's items build on your shadcn/ui parts and are one file each; `calendar` is now `editor-calendar`.
