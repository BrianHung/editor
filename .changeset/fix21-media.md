---
"@editor-components/media": minor
---

Breaking (API freeze): `setMediaAttrs(attrs, { pos, name }?)` with `SetMediaAttrsOptions`. `useMediaPicker().upload(file, attrs)` writes `attrs` with the file, in one undo step, or not at all when the block refuses the file. The `data:` URL reader lets go of its abort listener once the read ends.
