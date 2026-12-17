# Draft: a render between a caret move and its `selectionchange` loses the move

Not filed; filing needs the user's yes. For `handlewithcare/react-prosemirror`, against 3.4.1.
`packages/react/test/selection-commit.test.tsx` reproduces it through `Editor.Root` as a
`test.fails`, so it turns red when a release fixes it.

---

**Title:** Caret moves made by the browser are lost when the editor re-renders before `selectionchange`

### What happens

The browser moves the DOM selection (an arrow key, a click) and fires `selectionchange` later, as a
task of its own. If anything renders `<ProseMirror>` in between (a transaction that leaves the
selection alone: a plugin's meta, presence, an upload's progress), the move never reaches the
state. The DOM caret stays where the browser put it, `view.state.selection` stays where it was, and
the next transaction, or the next key's `forceFlush`, works from the old position.

### Why

`ReactEditorView.commitPendingEffects()` runs in a layout effect on every render and does:

```js
this.domSel.range = this.domSel.readRange();
super.update(this.nextProps);
```

Setting `domSel.range` to the DOM's current selection marks the unread change as read. When its
`selectionchange` arrives, `DOMSelState.read()` sees `range.eq(sel) && active && synced` and returns
false, so `DOMObserver.flush` never reads it.

### Repro

Only react-prosemirror and ProseMirror, in jsdom. It fails on 3.4.1 with "expected 4 to be 2", and
passes without the render in between:

```tsx
import { ProseMirror, ProseMirrorDoc, reactKeys, useEditorEffect } from "@handlewithcare/react-prosemirror";
import { act, render } from "@testing-library/react";
import { Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { expect, test } from "vitest";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} } });

function Grab({ onView }: { onView: (view: EditorView) => void }) {
  useEditorEffect((v) => {
    onView(v);
  });
  return null;
}

test("a render between a caret move and its selectionchange keeps the move", async () => {
  let view: EditorView | undefined;
  function Editor() {
    const [state, setState] = useState(() =>
      EditorState.create({ doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("hello")])]), plugins: [reactKeys()] }),
    );
    return (
      <ProseMirror state={state} dispatchTransaction={(tr) => setState((s) => s.apply(tr))}>
        <ProseMirrorDoc />
        <Grab onView={(v) => (view = v)} />
      </ProseMirror>
    );
  }
  render(<Editor />);
  if (!view) throw new Error("no view");
  const v = view;
  v.focus();
  await act(async () => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4))));
  const text = v.dom.querySelector("p")?.firstChild;
  if (!text) throw new Error("no text");
  document.getSelection()?.collapse(text, 1);
  await act(async () => v.dispatch(v.state.tr.setMeta("tick", true)));
  await act(async () => document.dispatchEvent(new Event("selectionchange")));
  expect(v.state.selection.head).toBe(2);
});
```

### What we tried, and why each failed

We patched our copy three ways before deciding not to carry a patch.

1. **Read the DOM selection at the start of the commit** (`if (domSel.read()) domObserver.flush()`).
   The repro passes, but typing breaks: when React has just replaced the text node the caret was in,
   the DOM selection at commit time is where React's change left it (offset 0), not where the user
   put it, and reading it moves the caret to the start on every keystroke.

2. **Note an unread selection during render, read it at commit if React left it where it was.**
   `update()` runs during render, before React touches the DOM; a DOM selection that differs from
   `domSel.range` there predates the render. The commit flushed it only if the DOM selection was
   still the same, the committed state left the selection alone, and the view had focus and was
   following the selection. The repro and our unit tests pass, but an unrelated end-to-end test
   (a link popover reached by arrowing into a link) failed 4 runs in 30, against none without it.
   The only selection it read in those runs was at page load: a DOM selection at the start of the
   title that no user made. Flushing it runs ProseMirror's "browser reset the selection after
   focus" heuristic and `scrollToSelection`. The commit marking such changes as read is, it seems,
   also what keeps stray selection changes like that one from ever being read.

3. **Keep the change unread, for its own `selectionchange` to read.** Instead of flushing, leave
   `domSel.synced` false after `super.update`, so the event reads the move when it comes. The
   link test passes 30 of 30, but the repro still fails: `markDamage(ChildList)` makes the base
   class's `update` redraw, and that writes the state's selection into the DOM over the browser's
   move before the event arrives. Avoiding that needs a change to how the commit drives the base
   class's update, which we didn't attempt.

So the commit can't tell a move a person made from a selection change something else caused, and
reading the move later is undone by the base class's update. We'd rather the fix come from someone
who knows why the commit marks the selection as read.
