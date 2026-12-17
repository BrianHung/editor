---
"@editor-components/react": minor
"@editor-components/autocomplete": patch
"@editor-components/composer": patch
"@editor-components/math": patch
---

`useMergedRef(own, passed)` gives a part's element to its own ref and a forwarded one; the parts that merged refs by hand use it. `Editor.Root` is split into the hooks it is made of, and it and `Editor.Provider` keep one stack of compartment asks. No props change.
