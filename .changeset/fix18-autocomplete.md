---
"@editor-components/autocomplete": minor
---

Breaking (API freeze): `Autocomplete.GroupLabel` is a part that names its `Group`, in place of `Group`'s `label` and `labelProps`; `Autocomplete.RootProps` names the root's props. Enter while an input method composes never picks; an `apply` that edits nothing leaves typing as typing; `useCompletionList` lets go of its list from its effect's cleanup.
