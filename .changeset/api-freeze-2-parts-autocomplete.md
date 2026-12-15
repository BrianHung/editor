---
"@editor-components/autocomplete": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `Autocomplete.List`, `Group`, `Item`, `CloseItem`, `Label` and `Status` take a `ref` to the element they draw; `Autocomplete.LabelProps` and `Autocomplete.StatusProps` name their props.
