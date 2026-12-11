---
"@editor-components/react": minor
---

`PageEditor` mounts the `@` menu by default, as Notion's page has one: days first (@today, @next friday), then the people and pages given as `mentions` (`MentionSection[]`, each listed or searched for). Pass `mentionMenu` for your own menu, or `null` for none when another part opens one, as with `slashMenu`.
