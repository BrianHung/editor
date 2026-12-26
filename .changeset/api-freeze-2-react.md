---
"@editor-components/react": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `useCopy(duration?)` is `useCopy({ duration })` (`UseCopyOptions`). Under `Editor.Provider`, `useCompartment` swaps the compartment's facet values in a transaction (`compartment.swap`) rather than throwing. `Editor.Root` warns once in development when `extension` or `schema` changes after mount, which it ignores.
