import { defineCommands, defineMarks, definePlugin, union } from "@editor-components/core";
import type { MarkType } from "prosemirror-model";
import { type Command, type EditorState, Plugin } from "prosemirror-state";

const URL_PATTERN = /^(https?:\/\/|mailto:)[^\s]+$/i;

/** The range of the link the cursor is in, or the selection's own range when it has one. */
export function linkRange(state: EditorState, type: MarkType): { from: number; to: number } | null {
  const { $from, from, to, empty } = state.selection;
  if (!empty) return { from, to };
  // The block's runs of text carrying one link each; the cursor's is the one around it.
  let start = $from.start();
  const runs: { from: number; to: number; href: unknown }[] = [];
  $from.parent.forEach((node) => {
    const mark = type.isInSet(node.marks);
    const end = start + node.nodeSize;
    if (mark) {
      const last = runs.at(-1);
      if (last && last.to === start && last.href === mark.attrs.href) last.to = end;
      else runs.push({ from: start, to: end, href: mark.attrs.href });
    }
    start = end;
  });
  return runs.find((r) => r.from <= $from.pos && $from.pos <= r.to) ?? null;
}

const setLink =
  (href: string, title?: string): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.link;
    const range = type && linkRange(state, type);
    if (!type || !range || range.from === range.to) return false;
    dispatch?.(state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, type.create({ href, title: title ?? null })));
    return true;
  };

const unsetLink = (): Command => (state, dispatch) => {
  const type = state.schema.marks.link;
  const range = type && linkRange(state, type);
  if (!type || !range) return false;
  dispatch?.(state.tr.removeMark(range.from, range.to, type));
  return true;
};

/** A URL pasted over a selection links it, as in Notion and Slack, instead of replacing it. */
const pasteOverSelection = () =>
  new Plugin({
    props: {
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain")?.trim();
        if (!text || !URL_PATTERN.test(text) || view.state.selection.empty) return false;
        return setLink(text)(view.state, view.dispatch);
      },
    },
  });

/** Links: `setLink(href)`, `unsetLink()`, and a URL pasted over selected text links it. */
export function defineLink() {
  return union(
    defineMarks({
      link: {
        attrs: { href: { validate: "string" }, title: { default: null } },
        inclusive: false,
        parseDOM: [{ tag: "a[href]", getAttrs: (dom) => ({ href: dom.getAttribute("href"), title: dom.getAttribute("title") }) }],
        toDOM: (mark) => ["a", { href: mark.attrs.href, title: mark.attrs.title }, 0],
      },
    }),
    defineCommands({ setLink, unsetLink }),
    definePlugin(pasteOverSelection()),
  );
}
