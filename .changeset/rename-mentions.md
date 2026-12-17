---
"@editor-components/mentions": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `mentions()` and `dateMentions()` replace `defineMentions()` and `defineDateMentions()`. `mentions()` brings its Markdown rules (`mentions.markdown({ kinds })`); the `/markdown` entry is gone. From `/react`, `mentions()` and `dateMentions()` are the features with their views, in place of `defineMentionViews()` and `defineDateMentionViews()`.
