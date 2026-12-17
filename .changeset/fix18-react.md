---
"@editor-components/react": patch
---

`Editor.Root` no longer undoes a `compartment.swap` on the next `useExtension`; under `Editor.Provider`, stacked `useCompartment`s give back the value before, latest last, from the parts' effects.
