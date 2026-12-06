/** What the pointer rests on: a link, or a mention of a person, page, issue or anything else. */
export type PreviewTarget = { kind: "link"; href: string; text: string } | { kind: "mention"; id: string; mentionKind: string; label: string };

/** The elements a preview is for: links, and mentions as `@editor-components/mentions` draws them. */
export const PREVIEW_SELECTOR = "a[href], [data-mention]";

/**
 * The link or mention `element` is, or is inside, as long as that is within `root`; otherwise null.
 * A mention is read from its `data-id` and `data-kind` and the text of its `[data-mention-label]`.
 */
export function previewTarget(element: Element | null, root?: Element): PreviewTarget | null {
  const found = element?.closest(PREVIEW_SELECTOR);
  if (!found || (root && !root.contains(found))) return null;
  if (found.hasAttribute("data-mention")) {
    const id = found.getAttribute("data-id");
    if (!id) return null;
    const label = found.querySelector("[data-mention-label]")?.textContent ?? found.textContent ?? "";
    return { kind: "mention", id, mentionKind: found.getAttribute("data-kind") ?? "", label };
  }
  return { kind: "link", href: found.getAttribute("href") ?? "", text: found.textContent ?? "" };
}

/** The element a target was read from: what the card is placed against. */
export function previewElement(element: Element | null, root?: Element): Element | null {
  const found = element?.closest(PREVIEW_SELECTOR) ?? null;
  return found && (!root || root.contains(found)) ? found : null;
}
