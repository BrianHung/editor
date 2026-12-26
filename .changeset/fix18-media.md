---
"@editor-components/media": minor
---

Breaking (API freeze): `MediaBlock.Caption` and `MediaBlock.FileRow` forward a ref and take `render`; `FileRow` draws `[data-slot=file-row]`, its children after the link. `FrameProps`, `CaptionProps`, `RootProps` and `ResizeProps` are named, and `define{Image,Video,File}Views` take `MediaViewsOptions`. A caption takes pasted blocks as one line; replacing a block twice, or while it uploads, keeps its first state; a copy of a failed upload says failed, with Retry.
