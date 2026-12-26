---
"@editor-components/block-handle": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `BlockHandle.Add` and `BlockHandle.Drag` take a `ref` (React 18 too), and their props are only `BlockHandle.AddProps` and `BlockHandle.DragProps`, no longer `BlockHandleAddProps` and `BlockHandleDragProps`.
