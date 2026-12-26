---
"@editor-components/core": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `setMode(mode)` is a command, swapping the mode compartment; `effectValues(tr, type)` reads one kind's values and `effectsIn(tr)` every effect. `compartment.swap` survives the owner's reconfigure of other compartments, a stacked swap gives back the one before, and a swap is refused when a plugin, rule or key binding read a facet it would change. Keymaps do nothing while an input method composes (`isComposing`); `sequence` no longer copies a normalizer's `addToHistory: false` onto the whole command; `compartment.get` reads nested compartments. `pasteOneLine` pastes blocks as one line of text.
