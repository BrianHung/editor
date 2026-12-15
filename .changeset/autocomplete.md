---
"@editor-components/autocomplete": minor
---

First release. Completions from sources that answer now or later, on CodeMirror's model: the `completionSources` facet, `defineAutocomplete`, and headless `Autocomplete` parts and `useAutocomplete()` in `/react`, with submenus and `openCompletionWith(trigger)`.

Breaking (API freeze, see `docs/api-freeze.md`): `Option` is `CompletionOption`, and `match`, `Match` and `MatchRanges` are `matchLabel`, `LabelMatch` and `LabelMatchRanges`, for what they match; `completionOptionId` is no longer exported; the parts take `render`.
