import { clearCodeCaptionFocus, codeCaptionFocus, setCodeCaption } from "@editor-components/code-block";
import { definePlugin } from "@editor-components/core";
import { useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { widget } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, Selection, TextSelection } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import { forwardRef, type KeyboardEvent, useEffect, useRef } from "react";

interface CaptionProps {
  getPos: () => number | undefined;
}

/**
 * The code block a caption follows: it sits just after the block's end. Between a change and the
 * widget's next render its position can be off by the change, so a position inside the block, or
 * past the end, still finds it.
 */
const blockBefore = (doc: Node, after: number) => {
  const $pos = doc.resolve(Math.min(after, doc.content.size));
  const node = $pos.nodeBefore;
  if (node?.type.spec.code) return { node, pos: $pos.pos - node.nodeSize };
  return $pos.depth > 0 && $pos.parent.type.spec.code ? { node: $pos.parent, pos: $pos.before() } : null;
};

/**
 * A code block's caption: a field under the block that writes the block's `caption`. Enter and ↓ at
 * its end go on to the line after the block, ↑ at its start and Escape go back into the code, and
 * Backspace in an empty caption takes it away.
 */
const CodeCaption = forwardRef<HTMLDivElement, CaptionProps>(function CodeCaption({ getPos }, ref) {
  const view = useEditorView();
  const editable = useEditable();
  const field = useRef<HTMLTextAreaElement>(null);
  const block = useEditorState(
    (state) => {
      const after = getPos();
      const found = after === undefined ? null : blockBefore(state.doc, after);
      return found ? { pos: found.pos, caption: found.node.attrs.caption as string | null, focus: codeCaptionFocus(state) === found.pos } : null;
    },
    (a, b) => a?.pos === b?.pos && a?.caption === b?.caption && a?.focus === b?.focus,
  );

  useEffect(() => {
    if (!block?.focus || !view) return;
    const el = field.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
    // After React's commit: a dispatch now would flush a render inside this one.
    queueMicrotask(() => {
      if (!view.isDestroyed) clearCodeCaptionFocus()(view.state, view.dispatch);
    });
  }, [block?.focus, view]);

  if (!block || block.caption === null) return <div ref={ref} hidden />;

  const write = (caption: string | null) => view && setCodeCaption(caption, block.pos)(view.state, view.dispatch);
  const toText = (where: "code" | "after") => {
    if (!view) return;
    const node = view.state.doc.nodeAt(block.pos);
    if (!node) return;
    const sel =
      where === "code"
        ? TextSelection.create(view.state.doc, block.pos + node.nodeSize - 1)
        : Selection.near(view.state.doc.resolve(Math.min(block.pos + node.nodeSize, view.state.doc.content.size)), 1);
    view.dispatch(view.state.tr.setSelection(sel).scrollIntoView());
    view.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = el.selectionStart === el.value.length;
    if (e.key === "Escape" || (e.key === "ArrowUp" && atStart)) {
      e.preventDefault();
      toText("code");
    } else if ((e.key === "Enter" && !e.shiftKey) || (e.key === "ArrowDown" && atEnd)) {
      e.preventDefault();
      toText("after");
    } else if (e.key === "Backspace" && el.value === "") {
      e.preventDefault();
      write(null);
      toText("code");
    }
  };

  return (
    <div ref={ref} data-slot="code-caption">
      <textarea
        ref={field}
        rows={1}
        aria-label="Caption"
        placeholder="Write a caption…"
        readOnly={!editable}
        value={block.caption}
        onChange={(e) => write(e.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
});

const key = new PluginKey("code-caption");

/** A caption field after each code block that has one. Its events are its own, not the editor's. */
export const defineCodeCaptions = () =>
  definePlugin(
    new Plugin({
      key,
      props: {
        decorations(state) {
          const widgets: ReturnType<typeof widget>[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.spec.code && node.isTextblock && node.attrs.caption !== null && node.attrs.caption !== undefined) {
              widgets.push(
                widget(pos + node.nodeSize, CodeCaption as never, {
                  side: -1,
                  key: `code-caption-${pos}`,
                  stopEvent: () => true,
                  ignoreSelection: true,
                }),
              );
            }
            return !node.isTextblock;
          });
          return DecorationSet.create(state.doc, widgets);
        },
      },
    }),
  );
