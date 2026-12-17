---
"@editor-components/react": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `PartProps<T>` includes `ref` (`ComponentPropsWithRef<T>`), so a part's props type says it takes a ref, as Base UI's parts do; every headless part in the packages forwards it to the element it draws.
