---
"@editor-components/find": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): every `Find` part takes a `ref` to the element it draws. `FindRootProps` and `FindToggleProps` are only `Find.RootProps` and `Find.ToggleProps` (with `Find.InputProps` and `Find.ButtonProps`), and `FindCloseOptions` is gone: `UseFind.close` takes `{ focus?: boolean }`.
