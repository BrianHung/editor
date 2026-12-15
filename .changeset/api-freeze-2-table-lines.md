---
"@editor-components/table": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `actOnTableLine(tablePos, line, action)` is four commands, `insertTableLine(tablePos, line, "before" | "after")`, `duplicateTableLine(tablePos, line)`, `clearTableLine(tablePos, line)` and `deleteTableLine(tablePos, line)`, as `appendTableLine`, `moveTableLine` and `selectTableLine` are their own.
