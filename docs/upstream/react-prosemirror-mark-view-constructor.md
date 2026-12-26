# Draft: a mark view constructor never draws

Not filed; filing needs the user's yes. For `handlewithcare/react-prosemirror`, against 4.0.2.
`packages/react/src/views.tsx` draws marks with components instead, and
`packages/react/test/view-components.test.tsx` holds a marked word to staying on the page.

---

**Title:** `MarkViewConstructorView` never creates its mark view, and the marked text is lost

### What happens

A plugin's `markViews` constructor, which prosemirror-view draws, draws nothing under
`<ProseMirror>`: the mark's element is an empty `<span>`, and its text is gone from the page while
it stays in the document.

`MarkViewConstructorView` passes `() => ref.current` to `useMarkViewDescription` as the mark's DOM,
but puts `innerRef` on the element it renders. `ref` is never attached, so `create` finds no DOM,
returns early, and never calls the constructor; the children have no `contentDOM` to portal into.

### Reproduce

```tsx fragment
const strong = new Plugin({
  props: { markViews: { strong: () => { const dom = document.createElement("strong"); return { dom, contentDOM: dom }; } } },
});
// A state with `strong` and reactKeys(), and the document <p><strong>bold</strong> text</p>:
<ProseMirror state={state}><ProseMirrorDoc /></ProseMirror>
// Drawn: <p><span></span> text</p>
```

### Ask

Attach `ref` to the rendered wrapper (or read `innerRef` in `getDOM`), as `NodeViewConstructorView`
does for nodes with `cloneElement(..., { ref })`.
