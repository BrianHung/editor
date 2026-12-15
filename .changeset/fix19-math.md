---
"@editor-components/math": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `useMathEditor().close` takes options, `close({ exit, focus })` (`MathCloseOptions`), in place of `close(exit, focusText)`, as `useFind().close({ focus })` does.
