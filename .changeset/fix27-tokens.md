---
"@editor-components/react": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): the token manifest is `tokenGroups`, groups of `TokenSpec { name, value?, fallback? }`, in place of `defaultTokens` and `unsetTokens`; a menu's own tokens work under any menu name, so `menuScopes` is gone; `--editor-outer-*` is no longer a public token. The Slack and Notion looks no longer set the demo's own `--editor-presence-*`, `--editor-hint-foreground`, `--editor-broadcast-*`, `--editor-menu-description` and `--editor-swatch-checked-ring`.
