---
"@editor-components/react": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `defineNodeComponents` and `defineMarkComponents` are core's `nodeComponents.of` and `markComponents.of`. `useKeymap(keys, { prec })` takes a `Prec` function in place of `priority`. `ariaKeyShortcuts` and `isComposingKey` are exported here, no longer from core.
