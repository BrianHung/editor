---
"@editor-components/react": minor
"@editor-components/message": patch
---

Breaking (pre-release, see `docs/api-freeze.md` "Static tokens"): a part's own tokens are plain CSS on the part (`[data-menu="people"] { --editor-menu-width }`, `[data-slot="message-composer"] { --editor-h1-size }`), so `menuScopedTokens`, `composerScopedTokens`, `commentPopoverScopedTokens` and the `--editor-<name>-menu-*`, `--editor-composer-<text>` and `--editor-comment-popover-*` names are gone. The chrome tokens default to shadcn/ui's theme variables with a fallback for pages without them, so `shadcn.css` is removed. A message box's list items keep their 0.125rem by `message/styles.css`.
