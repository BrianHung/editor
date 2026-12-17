/** A list item read from markup that has no nesting of its own, with the depth it belongs at. */
export interface LeveledItem {
  li: HTMLElement;
  /** 1 for the outermost list. */
  level: number;
  ordered: boolean;
  /** The first number of a numbered list, when it isn't 1. */
  start?: number | undefined;
}

/**
 * Nested `<ul>` and `<ol>` from items in order, by their levels: Word writes a list as paragraphs
 * that only say their level, and Word for the web as one list per item. A level deeper than the one
 * before by more than one is one deeper; an item of the other kind than its level's list starts a
 * new list. Returns the outermost lists.
 */
export function nestByLevel(doc: Document, items: readonly LeveledItem[]): HTMLElement[] {
  const roots: HTMLElement[] = [];
  const stack: HTMLElement[] = [];
  const tag = (item: LeveledItem) => (item.ordered ? "OL" : "UL");
  for (const item of items) {
    const level = Math.min(Math.max(1, item.level), stack.length + 1);
    stack.length = Math.min(stack.length, level);
    if (stack.length === level && stack[level - 1]?.tagName !== tag(item)) stack.length = level - 1;
    let list = stack[level - 1];
    if (!list) {
      list = doc.createElement(tag(item).toLowerCase());
      if (item.ordered && item.start && item.start !== 1) list.setAttribute("start", String(item.start));
      const parent = stack[stack.length - 1];
      if (parent) {
        let last = parent.lastElementChild;
        if (!last) parent.append((last = doc.createElement("li")));
        last.append(list);
      } else roots.push(list);
      stack.push(list);
    }
    list.append(item.li);
  }
  return roots;
}
