---
"@editor-components/core": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `effectsOf(tr, type)` and `hasEffect(tr, type)` are gone; `effectsIn(tr, type)` gives one kind's values in order (`.length > 0` asks whether there is one). `resolve`, `Resolved` and `ResolveOptions` are `resolveExtension`, `ResolvedExtension` and `ResolveExtensionOptions`. `isInside` and `asSuggestion` are no longer exported: the suggest mode lets through what a filter marks `allowDocChange`, as every mode does.

`compartment.swap(extension)` swaps a compartment's facet values in a transaction, out of the undo history, as CodeMirror's `compartment.reconfigure` effect does, for code that can dispatch but doesn't own the state; `facetValue`, `compartment.get` and `compartment.reconfigure` read the swap. It throws when the swap would change plugins, keys, rules, nodes or views.

`inCode($pos)` is `isInCode($pos)`, as a yes-or-no reader is named.
