---
"@editor-components/media": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `parseAlign`, `parseSize` and `parseWidth` are `parseMediaAlign`, `parseMediaSize` and `parseMediaWidth`, and `pasteURL` is `pasteMediaURL`, as each only reads or pastes media. `FileRow` is `MediaBlock.FileRow`. `imageAttrsOf`, `videoAttrsOf`, `fileAttrsOf`, `selectedMediaOf`, `mediaPickerOf`, `acceptsMediaLink` and the `SelectedMedia` type are no longer exported: `mediaAttrsOf` and `MediaBlockAttrsOf<N>` read and type a block's attributes.
