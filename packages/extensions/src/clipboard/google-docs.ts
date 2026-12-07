/**
 * Google Docs. It wraps what it copies in `<b id="docs-internal-guid-…">` and writes every run of
 * text as a `<span>` with all of its styles inline: bold as `font-weight: 700`, a link's underline
 * and blue on the span inside the link, and a ticked to-do struck through.
 */

/** Take CSS properties off an element's inline style. */
function unstyle(el: HTMLElement, ...properties: string[]) {
  for (const property of properties) el.style.removeProperty(property);
}

export const isGoogleDocs = (doc: Document) => doc.querySelector('[id^="docs-internal-guid-"]') !== null;

/** Google Docs' HTML as its words mean it. */
export function cleanGoogleDocs(doc: Document) {
  if (!isGoogleDocs(doc)) return;
  const wrapper = doc.querySelector('b[id^="docs-internal-guid-"]');
  if (wrapper) {
    // A line break between blocks is an empty line; the one it ends with is nothing.
    for (const br of wrapper.querySelectorAll(":scope > br")) {
      if (br === wrapper.lastElementChild && !br.nextSibling?.textContent?.trim()) br.remove();
      else br.replaceWith(doc.createElement("p"));
    }
    wrapper.replaceWith(...wrapper.childNodes);
  }
  // A ticked to-do is struck through to show it is done, which its box already says.
  for (const el of doc.body.querySelectorAll<HTMLElement>('li[aria-checked="true"], li[aria-checked="true"] [style]'))
    unstyle(el, "text-decoration", "text-decoration-line");
  // A divider is copied inside a paragraph, which leaves an empty one on each side of it.
  for (const hr of doc.body.querySelectorAll("hr")) {
    for (const side of [hr.previousElementSibling, hr.nextElementSibling])
      if (side?.tagName === "P" && !side.textContent?.trim() && !side.querySelector("img")) side.remove();
  }
}
