---
"@editor-components/embed": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `embed()` replaces `defineEmbed()` and brings its Markdown rules; the `/markdown` entry is gone. The `embedProviders` facet is `embedProvider`. From `/react`, `embed()` is the feature with its views, in place of `defineEmbedViews()`.
