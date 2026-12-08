import type { EditorView } from "prosemirror-view";
import type { AutocompleteState } from "./state";
import type { Option } from "./types";

/**
 * What a screen reader hears of the list, from a live region of the editor's own: the text keeps
 * focus, and `aria-activedescendant` on a contenteditable is followed unreliably, so the list says
 * how many options it has and which one is highlighted.
 */
export interface CompletionAnnouncements {
  /** As a list opens, and as typing changes how many options it has: "12 results", "No results". */
  count(count: number): string;
  /** As the highlight comes to rest on an option: "Heading 2, 3 of 12". */
  option(option: Option, index: number, count: number): string;
}

export const defaultAnnouncements: CompletionAnnouncements = {
  count: (count) => (count === 0 ? "No results" : count === 1 ? "1 result" : `${count} results`),
  option: (option, index, count) => `${option.completion.displayLabel ?? option.completion.label}, ${index + 1} of ${count}`,
};

/** How long the highlight rests before it is said, so arrowing past options says only the last. */
const DELAY = 150;

/** What was last said of a list: a new count or another submenu is said as a count, a new highlight as an option. */
interface Heard {
  count: number;
  path: string;
  highlighted: number;
}

/**
 * An editor's live region: out of sight, on the page from the time the editor has autocomplete, so
 * a screen reader is already listening to it when a list opens.
 */
export class Announcer {
  readonly region: HTMLElement;
  private heard: Heard | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(doc: Document) {
    this.region = doc.createElement("div");
    this.region.setAttribute("role", "status");
    this.region.setAttribute("data-autocomplete-status", "");
    this.region.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    doc.body.append(this.region);
  }

  /** Say what changed in the list on screen (null while none is). */
  update(open: AutocompleteState | null, say: CompletionAnnouncements) {
    if (!open) {
      if (this.heard) this.say("");
      this.heard = null;
      return;
    }
    // A source still answering with nothing to show yet: wait for its answer rather than say "No results".
    if (open.pending && !open.options.length) return;
    const heard: Heard = { count: open.options.length, path: open.path.join("-"), highlighted: open.highlighted };
    const was = this.heard;
    this.heard = heard;
    const option = open.options[heard.highlighted];
    if (!was || was.count !== heard.count || was.path !== heard.path) this.say(say.count(heard.count));
    else if (was.highlighted !== heard.highlighted && option) this.say(say.option(option, heard.highlighted, heard.count));
  }

  /**
   * Put `message` in the region once things rest. Emptied first, so the same words said again
   * (back to an option, or to a count) are heard again.
   */
  private say(message: string) {
    clearTimeout(this.timer);
    this.region.textContent = "";
    if (message) this.timer = setTimeout(() => (this.region.textContent = message), DELAY);
  }

  destroy() {
    clearTimeout(this.timer);
    this.region.remove();
  }
}

/** Per editor rather than per plugin view: reconfiguring the editor remakes its plugin views, and the region stays. */
const announcers = new WeakMap<EditorView, Announcer>();

export function announcerOf(view: EditorView): Announcer {
  let announcer = announcers.get(view);
  if (!announcer) announcers.set(view, (announcer = new Announcer(view.dom.ownerDocument)));
  return announcer;
}

/** Take the region off the page once its editor is gone. */
export function dropAnnouncer(view: EditorView) {
  if (!view.isDestroyed) return;
  announcers.get(view)?.destroy();
  announcers.delete(view);
}
