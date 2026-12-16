import type { Fragment, Slice } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { isMath } from "./editing";

/**
 * A slice as plain text, with each whole equation in dollar signs: `$$x^2$$` in a line, which Notion
 * reads as an inline equation where one dollar is text, and `$$` lines around a block.
 */
export function mathClipboardText(slice: Slice): string {
  return text(slice.content, slice.openStart, slice.openEnd);
}

function text(fragment: Fragment, openStart: number, openEnd: number): string {
  let out = "";
  fragment.forEach((node, _offset, index) => {
    const first = index === 0;
    const last = index === fragment.childCount - 1;
    const open = (first && openStart > 0) || (last && openEnd > 0);
    const math: boolean = isMath(node);
    if (node.isText) out += node.text;
    // Part of one equation's source copies as just that.
    else if (math) out += open ? node.textContent : node.isBlock ? `$$\n${node.textContent}\n$$` : `$$${node.textContent}$$`;
    else if (node.isLeaf) out += node.type.spec.leafText?.(node) ?? "";
    else out += text(node.content, first ? Math.max(openStart - 1, 0) : 0, last ? Math.max(openEnd - 1, 0) : 0);
    if (node.isBlock && !last) out += "\n\n";
  });
  return out;
}

/** Plain text on the clipboard with equations in dollar signs, as Notion, Markdown and most math editors read them. */
export const mathClipboardPlugin = () => new Plugin({ props: { clipboardTextSerializer: (slice) => mathClipboardText(slice) } });
