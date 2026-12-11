import { codeCaptionOf, setCodeCaption } from "@editor-components/code-block";
import { clearCodeCaptionFocus, codeCaptionFocusOf } from "#internal";
import { definePlugin } from "@editor-components/core";
import { useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { widget } from "@handlewithcare/react-prosemirror";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, Selection, TextSelection } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import { forwardRef, type KeyboardEvent, useContext, useEffect, useRef } from "react";
import { CodeBlockLabels } from "./labels";

/**
 * How long a pause starts a new undo step: prosemirror-history's `newGroupDelay`, as the editor's
 * history plugin was given it (the plugin keeps its options as its spec's `config`), or its default.
 */
function newGroupDelay(state: EditorState): number {
  for (const plugin of state.plugins) {
    const config: unknown = Reflect.get(plugin.spec, "config");
    const delay = typeof config === "object" && config ? Reflect.get(config, "newGroupDelay") : undefined;
    if (typeof delay === "number") return delay;
  }
  return 500;
}

let typing = 0;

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
  const labels = useContext(CodeBlockLabels);
  const field = useRef<HTMLTextAreaElement>(null);
  // The run of keys being typed: what history groups into one undo step.
  const run = useRef<{ id: string; pos: number; time: number } | null>(null);
  const block = useEditorState(
    (state) => {
      const after = getPos();
      const found = after === undefined ? null : blockBefore(state.doc, after);
      return found ? { pos: found.pos, caption: codeCaptionOf(found.node), focus: codeCaptionFocusOf(state) === found.pos } : null;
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
  /**
   * Write a key's worth of typing. The caption is an attribute, and history joins only changes next
   * to each other in the text, which an attribute step never is: each key would be its own undo step.
   * Keys typed with no pause longer than history's `newGroupDelay` share a `composition` meta, which
   * history joins as it does an IME's keys, so a caption undoes the way the text around it does.
   */
  const type = (caption: string) => {
    if (!view) return;
    const now = Date.now();
    const last = run.current;
    const id = last && last.pos === block.pos && now - last.time <= newGroupDelay(view.state) ? last.id : `code-caption-${++typing}`;
    run.current = { id, pos: block.pos, time: now };
    setCodeCaption(caption, block.pos)(view.state, (tr) => view.dispatch(tr.setMeta("composition", id)));
  };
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
        aria-label={labels.caption}
        placeholder={labels.captionPlaceholder}
        readOnly={!editable}
        value={block.caption}
        onChange={(e) => type(e.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
});

const key = new PluginKey<DecorationSet>("code-caption");

/** Whether a node is a code block with a caption. */
const captioned = (node: Node) => !!node.type.spec.code && node.isTextblock && node.attrs.caption !== null && node.attrs.caption !== undefined;

/**
 * The caption widgets, mapped through each change rather than made again, so a caption keeps its
 * widget (and its field, and focus) when an edit above moves it. Only a block that gains or loses a
 * caption changes the set.
 */
function captions(doc: Node, set: DecorationSet, next: () => string): DecorationSet {
  const keep = new Set<number>();
  const add: ReturnType<typeof widget>[] = [];
  doc.descendants((node, pos) => {
    if (captioned(node)) {
      const at = pos + node.nodeSize;
      if (set.find(at, at).length) keep.add(at);
      else add.push(widget(at, CodeCaption, { side: -1, key: next(), stopEvent: () => true, ignoreSelection: true }));
    }
    return !node.isTextblock;
  });
  const gone = set.find().filter((d) => !keep.has(d.from));
  return gone.length || add.length ? set.remove(gone).add(doc, add) : set;
}

/** A caption field after each code block that has one. Its events are its own, not the editor's. */
export const defineCodeCaptions = () =>
  definePlugin(() => {
    let count = 0;
    const next = () => `code-caption-${++count}`;
    return new Plugin<DecorationSet>({
      key,
      state: {
        init: (_, state) => captions(state.doc, DecorationSet.empty, next),
        apply: (tr, set) => (tr.docChanged ? captions(tr.doc, set.map(tr.mapping, tr.doc), next) : set),
      },
      props: { decorations: (state) => key.getState(state) },
    });
  });
