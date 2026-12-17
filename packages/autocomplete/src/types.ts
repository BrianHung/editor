import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { CompletionContext } from "./context";
import type { LabelMatchRanges } from "./match";

/** A group of completions under a heading: "Basic blocks", "People". */
export interface CompletionSection {
  name: string;
  /** Lower first. Sections without a rank follow, in the order they first appear. */
  rank?: number | undefined;
}

/**
 * One thing a source offers. Add fields of your own (an icon, an avatar, a shortcut) by extending
 * it: `interface Block extends Completion { icon: LucideIcon }`.
 */
export interface Completion {
  /** What the query is matched against, and shown unless `displayLabel` is set. */
  label: string;
  /** Shown in place of `label`. Matched ranges aren't highlighted in it. */
  displayLabel?: string | undefined;
  /** Muted text after the label: "Embeds", "Tomorrow 9am". */
  detail?: string | undefined;
  /** More words the query matches, without showing them: `["h1", "title"]` for Heading 1. */
  keywords?: readonly string[] | undefined;
  /** Ranks it among equally good matches: -99 to 99. */
  boost?: number | undefined;
  /** Groups it under a heading. Completions without one come first. */
  section?: string | CompletionSection | undefined;
  /**
   * What picking it does. A string replaces the query (and its trigger) with that text; a function
   * is given the range to replace and does it all. By default the label replaces it.
   */
  apply?: string | Apply<this> | undefined;
  /**
   * Options of its own, a submenu: picking it (Enter, Tab or a click) shows them in the list's
   * place, named by its label, and Escape closes the list. With `submenuKeys`, → opens it as well,
   * and ← or Escape goes back. It has no `apply` of its own then.
   */
  submenu?: readonly Completion[] | undefined;
}

/**
 * What picking a completion does, given the range to replace. Declared as a method so its parameter
 * is checked both ways: a source of completions with fields of their own is still a source.
 */
type Apply<C> = { apply(view: EditorView, completion: C, from: number, to: number): void }["apply"];

/** What a source found: the options, and the range they would replace. */
export interface CompletionResult<C extends Completion = Completion> {
  /** Where the replaced text starts: the trigger's position for `/` and `@`. */
  from: number;
  /** Where it ends. Defaults to the cursor. */
  to?: number | undefined;
  /** Where the query starts, after the trigger. Defaults to `from`. */
  queryFrom?: number | undefined;
  /** What it offers here, matched against the query and ordered unless `filter` is false. */
  options: readonly C[];
  /**
   * While the text from `queryFrom` to the cursor still matches this, the result is kept and
   * filtered again rather than the source asked again: `/^\w*$/`. Without it, every keystroke asks
   * again, and the last options stay up (marked pending) until the answer comes.
   */
  validFor?: RegExp | ((query: string, from: number, to: number, state: EditorState) => boolean) | undefined;
  /** False when the source has already filtered and ordered its options for the query (a server search). */
  filter?: boolean | undefined;
  /** Shown in the query's place while it is empty: "Type to search". */
  placeholder?: string | undefined;
  /**
   * Keep the list open when nothing matches the query, for a "No results" row; Enter and Tab then
   * close it, as Escape does, and leave the text. A number keeps it open for that many characters
   * past the last query that matched, then closes it. By default the list closes.
   */
  keepEmpty?: boolean | number | undefined;
  /**
   * End the list with an option that closes it, as Escape does ("Close menu"): ↑ from the first
   * option and ↓ from the last land on it, Enter on it closes the list and leaves the text, and it
   * is highlighted alone while nothing matches. Home and End then stay with the list.
   */
  closeOption?: boolean | undefined;
}

/** Gives completions for a context, now or later; null when it has none here. */
export type CompletionSource<C extends Completion = Completion> = (
  context: CompletionContext,
) => CompletionResult<C> | null | Promise<CompletionResult<C> | null>;

/** A completion as shown: its source's result, where it matched, and its section. */
export interface CompletionOption<C extends Completion = Completion> {
  completion: C;
  /** Ranges of `completion.label` the query matched. */
  match: LabelMatchRanges;
  section: CompletionSection | null;
  /** @internal */
  score: number;
  /** Which of the editor's completion sources it came from, by index: with its label, a key for the option. */
  source: number;
}
