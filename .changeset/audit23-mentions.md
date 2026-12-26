---
"@editor-components/mentions": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `defineMentions` returns `Extension<"mention", never>`, so a union holding it keeps its node names.
