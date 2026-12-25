# Draft: a node view constructor's decorations land on a wrapper

Not filed; filing needs the user's yes. For `handlewithcare/react-prosemirror`, against 4.0.2.
`packages/react/src/views.tsx` draws a node with named parts as a component instead (`partsNode`),
and `packages/react/test/view-components.test.tsx` holds a callout, a to-do and a list item to having
no element around them.

---

**Title:** `NodeViewConstructorView` puts outer decorations' attributes on its own wrapper, not on the node view's `dom`

### What happens

Under `<ProseMirror>`, a plugin's `nodeViews` constructor's `dom` is appended inside a `<div>` (a
`<span>` for an inline node) that `NodeViewConstructorView` renders. The node's outer decorations go
through `wrapInDeco`, which clones their attributes onto that wrapper. prosemirror-view puts them on
the node view's own `dom` (`NodeViewDesc.applyOuterDeco` / `patchOuterDeco`), adding a wrapper only
for a decoration with a `nodeName`.

So the same `Decoration.node(from, to, { class: "callout" })` gives

- prosemirror-view: `<aside class="callout">…</aside>`
- react-prosemirror: `<div class="callout"><aside>…</aside></div>`

and a stylesheet written for one breaks under the other: `.callout > .icon` no longer matches, and
`display: flex` on the decorated element lays out the wrapper, not the node.

### Reproduce

```tsx fragment
const callout = new Plugin({
  props: {
    nodeViews: { callout: () => { const dom = document.createElement("aside"); return { dom, contentDOM: dom }; } },
    decorations: (state) => DecorationSet.create(state.doc, [Decoration.node(0, state.doc.firstChild!.nodeSize, { class: "callout" })]),
  },
});
// A state with `callout`, a `callout` node first, and reactKeys():
<ProseMirror state={state}><ProseMirrorDoc /></ProseMirror>
// Drawn: <div class="callout"><aside>…</aside></div>
```

### Ask

Apply outer decorations' attributes (those without `nodeName`) to `nodeView.dom` in the layout
effect that appends it, and remove them on update and destroy, as prosemirror-view's
`patchOuterDeco` does; keep a wrapper element only for decorations that name one. The wrapper
`NodeViewConstructorView` needs for React to own a node could then carry `display: contents`, so it
takes no part in layout.

### A second, smaller ask

Export `OutputSpec` (the component `DefaultNodeView` draws a `toDOM` with). A binding that adds
attributes to a node's parts draws the same spec as React elements; today it keeps its own copy
(`drawSpec` in `packages/react/src/views.tsx`).
