---
"@editor-components/composer": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `configureComposer` is gone. How the box is shown (`editing`, `placeholder`, `streaming`) is the `composerConfig` facet: give the values to `defineComposer({ editing, placeholder, streaming })`, or hold `composerConfig.of({ … })` in a compartment of your own and swap it while the editor runs (`compartment.swap`, not an edit). `Composer.Root`'s props win over both, swapped in the same way, under `Editor.Root` and `Editor.Provider` alike. `refuseSend(rule)` is `sendRules.of(rule)`, the facet the rules go to, as `completionSources.of` is; `ignoreKeys(keys)` is removed (swallow a key with `withPriority(defineKeymap({ "Mod-b": () => true }), Priority.high)`); `attachText` is no longer exported (`definePasteAsAttachment` is how text goes to the tray).
