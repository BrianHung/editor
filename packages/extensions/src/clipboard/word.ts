import { type LeveledItem, nestByLevel } from "./lists";

/**
 * Microsoft Word, on the desktop and on the web. Word writes a list as paragraphs, each saying its
 * list and level in `mso-list` and drawing its own marker; Word for the web writes one list per item,
 * each in a `ListContainerWrapper`, with the level in `data-aria-level`.
 */

/** `mso-list: l0 level2 lfo1`: list 0, level 2. */
const MSO_LIST = /mso-list:\s*(l\d+)\s+level(\d+)/i;

/** A marker Word drew for a numbered item: `1.`, `a)`, `(iv)`. Bullets are a symbol: `·`, `o`, `§`. */
const NUMBERED = /^\(?(\d+|[a-z]{1,3})[.)]$/i;

/** How each list level is numbered, from the `@list l0:level1 { mso-level-number-format: … }` rules in Word's styles. */
function listFormats(doc: Document): Map<string, { bullet: boolean; start?: number | undefined }> {
  const formats = new Map<string, { bullet: boolean; start?: number | undefined }>();
  const css = [...doc.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
  for (const [, list, level, body = ""] of css.matchAll(/@list\s+(l\d+):level(\d+)\s*\{([^}]*)\}/gi)) {
    const format = /mso-level-number-format:\s*([\w-]+)/i.exec(body)?.[1]?.toLowerCase();
    const start = /mso-level-start-at:\s*(\d+)/i.exec(body)?.[1];
    // Word leaves the format out for decimal numbers.
    formats.set(`${list}:${level}`, { bullet: format === "bullet" || format === "image", ...(start ? { start: Number(start) } : {}) });
  }
  return formats;
}

/** The marker Word drew for an item, taken out of it: the element styled `mso-list: Ignore`. */
function takeMarker(item: Element): string {
  let marker = "";
  for (const el of item.querySelectorAll("[style]")) {
    if (!/mso-list:\s*ignore/i.test(el.getAttribute("style") ?? "")) continue;
    marker += el.textContent ?? "";
    el.remove();
  }
  return marker.replace(/[\s ]+/g, "");
}

const startOf = (marker: string): number | undefined => {
  const n = /^\(?(\d+)/.exec(marker)?.[1];
  return n ? Number(n) : undefined;
};

/** Word desktop's list paragraphs as nested lists, and its empty `<o:p>` elements gone. */
function wordLists(doc: Document) {
  for (const op of [...doc.getElementsByTagName("o:p")]) op.remove();
  const paragraphs = [...doc.body.querySelectorAll("[style*=mso-list]")].filter((el) => MSO_LIST.test(el.getAttribute("style") ?? ""));
  if (!paragraphs.length) return;
  const formats = listFormats(doc);
  // Runs of list paragraphs that follow one another; a heading numbered by a list stays a heading.
  const runs: Element[][] = [];
  for (const p of paragraphs) {
    if (/^H[1-6]$/.test(p.tagName)) {
      takeMarker(p);
      continue;
    }
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (run && last?.nextElementSibling === p) run.push(p);
    else runs.push([p]);
  }
  for (const run of runs) {
    const anchor = doc.createComment("");
    run[0]?.before(anchor);
    const items: LeveledItem[] = run.map((p) => {
      // Every paragraph here matched MSO_LIST when it was picked.
      const [, list = "", level = "1"] = MSO_LIST.exec(p.getAttribute("style") ?? "") ?? [];
      const marker = takeMarker(p);
      const format = formats.get(`${list}:${level}`);
      const known = [...formats.keys()].some((key) => key.startsWith(`${list}:`));
      const ordered = format ? !format.bullet : known || NUMBERED.test(marker);
      const li = doc.createElement("li");
      p.removeAttribute("style");
      p.removeAttribute("class");
      li.append(p);
      return { li, level: Number(level), ordered, start: ordered ? (format?.start ?? startOf(marker)) : undefined };
    });
    anchor.replaceWith(...nestByLevel(doc, items));
  }
}

/** Word for the web's lists, one per item in consecutive wrappers, as nested lists. */
function wordOnlineLists(doc: Document) {
  const runs: Element[][] = [];
  for (const wrapper of doc.body.querySelectorAll(".ListContainerWrapper")) {
    // A numbered heading is a list of one item; it stays a heading, without its number.
    const headings = wrapper.querySelectorAll("li [role=heading]");
    if (headings.length) {
      wrapper.replaceWith(...headings);
      continue;
    }
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1]?.nextElementSibling === wrapper) run.push(wrapper);
    else runs.push([wrapper]);
  }
  for (const run of runs) {
    const items: LeveledItem[] = run.flatMap((wrapper) =>
      [...wrapper.querySelectorAll("li")].map((li) => ({
        li,
        level: Number(li.getAttribute("data-aria-level")) || 1,
        ordered: li.parentElement?.tagName === "OL",
      })),
    );
    run[0]?.before(...nestByLevel(doc, items));
    for (const wrapper of run) wrapper.remove();
  }
  // The space Word for the web ends each paragraph with.
  for (const end of doc.body.querySelectorAll(".EOP")) end.remove();
}

/** Word's HTML made plain: lists from its list paragraphs, and its markup that isn't content gone. */
export function cleanWord(doc: Document) {
  wordLists(doc);
  wordOnlineLists(doc);
}
