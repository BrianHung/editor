import { phrase } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import type { AutocompleteState } from "./active";
import type { CompletionOption } from "./types";

/** The list an announcement is about: its name, and what it shows. */
interface AnnouncedList {
  /** The listbox's `aria-label` ("Blocks"), or a submenu's option label, as `autocompletion.setList` was given it. */
  label: string | undefined;
  state: AutocompleteState;
}

/** What a screen reader hears as a list opens, and as typing changes how many options it has: "Blocks, 12 results", "No results". */
function countText(state: EditorState, count: number, label: string | undefined): string {
  if (label)
    return count === 0
      ? phrase(state, "$1, no results", label)
      : count === 1
        ? phrase(state, "$1, 1 result", label)
        : phrase(state, "$1, $2 results", label, count);
  return count === 0 ? phrase(state, "No results") : count === 1 ? phrase(state, "1 result") : phrase(state, "$1 results", count);
}

/** What a screen reader hears as the highlight comes to rest on an option: "Heading 2, 3 of 12". */
const optionText = (state: EditorState, option: CompletionOption, index: number, count: number) =>
  phrase(state, "$1, $2 of $3", option.completion.displayLabel ?? option.completion.label, index + 1, count);

/** How long the highlight rests before it is said, so arrowing past options says only the last. */
const DELAY = 150;

/** What was last said of a list: a new count, name or submenu is said as a count, a new highlight as an option. */
interface Heard {
  label: string | undefined;
  count: number;
  path: string;
  highlighted: number;
}

/**
 * What a screen reader hears of the list, from a live region of the editor's own: the text keeps
 * focus, and `aria-activedescendant` on a contenteditable is followed unreliably, so the list says
 * how many options it has and which one is highlighted, in the words of the editor's `phrases`.
 * An editor's live region: out of sight, on the page from the time the editor announces (`announce`), so
 * a screen reader is already listening to it when a list opens.
 */
export class Announcer {
  readonly region: HTMLElement;
  private heard: Heard | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(doc: Document) {
    this.region = doc.createElement("div");
    this.region.setAttribute("role", "status");
    this.region.setAttribute("data-slot", "autocomplete-announcer");
    this.region.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    doc.body.append(this.region);
  }

  /** Say what changed in the list on screen (null while none is), in the words of `state`'s editor. */
  update(list: AnnouncedList | null, state: EditorState) {
    if (!list) {
      if (this.heard) this.say("");
      this.heard = null;
      return;
    }
    const open = list.state;
    // A source still answering with nothing to show yet: wait for its answer rather than say "No results".
    if (open.pending && !open.options.length) return;
    const heard: Heard = { label: list.label, count: open.options.length, path: open.path.join("-"), highlighted: open.highlighted };
    const was = this.heard;
    this.heard = heard;
    const option = open.options[heard.highlighted];
    if (!was || was.label !== heard.label || was.count !== heard.count || was.path !== heard.path) this.say(countText(state, heard.count, list.label));
    else if (was.highlighted !== heard.highlighted && option) this.say(optionText(state, option, heard.highlighted, heard.count));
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
