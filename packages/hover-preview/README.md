# @editor-components/hover-preview

A card when the pointer rests on a link or a mention in an [@editor-components](https://editor-components.brianhung.me) editor. The package says which one it is and when to show the card; you choose what the card holds.

```sh
npm install @editor-components/hover-preview
```

```tsx
import { useHoverPreview } from "@editor-components/hover-preview/react";

const { open, target, pending, anchor, popupProps, close } = useHoverPreview();
```

- `target` is `{ kind: "link", href, text }` or `{ kind: "mention", id, mentionKind, label }`.
- `pending` is the target the pointer is resting on before its card opens, in the same shape, so what the card holds can load during the delay; null once the card opens or the pointer moves off. Open the card when `open` and its content is ready, and it shows once, at its final size.
- `anchor` is the link or mention to place the card against, as a `VirtualAnchor`; spread `popupProps` on the card so the pointer can move onto it.
- The card opens after 500ms (`delay`), switches at once between targets while it shows, and closes 150ms after the pointer leaves (`closeDelay`), on typing, or with `close()`. Screens without hover get none.

`previewTarget(element, root?)` reads the same target from any element, with no React.

For a ready card on Base UI, see [Hover Preview](https://editor-components.brianhung.me/docs/hover-preview/).
