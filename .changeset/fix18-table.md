---
"@editor-components/table": minor
---

Breaking (API freeze): `useTableControls`' `can(command)` and `run(command)` take the root's line commands (`TableLineCommand`) instead of `can(action)` and `act(action)` over `TableLineAction`. `TableControls.RootProps` names the root's props.
