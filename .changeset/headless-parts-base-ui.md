---
"@editor-components/react": minor
"@editor-components/autocomplete": minor
"@editor-components/block-handle": minor
"@editor-components/code-block": minor
"@editor-components/composer": minor
"@editor-components/emoji": minor
"@editor-components/find": minor
"@editor-components/link-popover": minor
"@editor-components/math": minor
"@editor-components/media": minor
"@editor-components/message": minor
"@editor-components/page": minor
"@editor-components/table": minor
"@editor-components/toolbar": minor
---

Breaking (see `docs/api-freeze.md`, "Headless parts on Base UI"): every headless part is built on Base UI's `useRender`, so `render` takes `(props, state)` as Base UI's parts do, and `Part`, `PartProps`, `PartTag` and `RenderProp` are gone from `@editor-components/react` (use `useRender.ComponentProps<T>`); `defaultAction(handler, action)` is new. `Toolbar` is Base UI's `Toolbar`, `Find.Toggle` its `Toggle`, and React Aria is no longer a peer of any package: `@base-ui/react` is. Composer flags are bare (`data-empty=""`).
