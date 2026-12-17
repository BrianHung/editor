---
"@editor-components/message": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `copyOf(range, root, schema, markdown?)` is `copyOf(range, { root, schema, markdown })`, its options an object (`CopyOptions`).
