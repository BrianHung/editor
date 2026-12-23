import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { LabelMatchRanges } from "./list";
import type { Node } from "prosemirror-model";
import { isInCode } from "@editor-components/core";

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
  /** Shown in the query's place while it is empty and nothing follows it: "Type to search", a phrase. */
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

/**
 * The text of the block `from` is in, from `from` to `to`, one character a position: a line break as
 * `\n` and any other inline node as `￼`s, its content included, so an equation's TeX is no text.
 * Only the inline nodes between are read.
 */
export function lineText(doc: Node, from: number, to: number): string {
  const $from = doc.resolve(from);
  if (!$from.parent.isTextblock || to > $from.end()) return doc.textBetween(from, to, "\n", "￼");
  const start = $from.start();
  let text = "";
  $from.parent.nodesBetween(from - start, to - start, (node, offset) => {
    const a = Math.max(from - start, offset);
    const b = Math.min(to - start, offset + node.nodeSize);
    if (node.isText) text += node.textContent.slice(a - offset, b - offset);
    else text += node.type.spec.linebreakReplacement ? "\n" : "￼".repeat(b - a);
    return false;
  });
  return text;
}

/** How far back from the cursor `textBefore` reads: enough for any word or trigger, bounded for a long line. */
const READ_BACK = 250;

/** Whether a pattern's source ends in an anchoring `$`, not an escaped `\$`. */
export const anchoredAtEnd = (source: string) => /(?:^|[^\\])(?:\\\\)*\$$/.test(source);

/** What a source is asked about: the state, where the cursor is, and whether a key asked for it. */
export class CompletionContext {
  /** @internal */
  abortListeners: (() => void)[] | null = [];

  constructor(
    readonly state: EditorState,
    /** The cursor. */
    readonly pos: number,
    /** Whether it was asked for (⌃Space, `autocompletion.open`) rather than opened by typing. */
    readonly explicit: boolean,
  ) {}

  /**
   * The text of the cursor's block before the cursor, at most 250 characters of it, with a line
   * break as `\n` and any other inline node as `￼`s.
   */
  textBefore(): string {
    const $pos = this.state.doc.resolve(this.pos);
    if (!$pos.parent.isTextblock) return "";
    return lineText(this.state.doc, Math.max($pos.start(), this.pos - READ_BACK), this.pos);
  }

  /** The match of `expr` that ends at the cursor, in the cursor's block, or null. */
  matchBefore(expr: RegExp): { from: number; to: number; text: string } | null {
    const text = this.textBefore();
    const source = anchoredAtEnd(expr.source) ? expr.source : `(?:${expr.source})$`;
    const found = new RegExp(source, expr.flags.replace("g", "")).exec(text);
    if (!found) return null;
    return { from: this.pos - found[0].length, to: this.pos, text: found[0] };
  }

  /**
   * The trigger (`/`, `@`, `[[`) the cursor is after, at the start of its block or after a space or
   * `(`, and the query typed since: `from` is the trigger's position, `queryFrom` where the query
   * starts. A query is at most 32 characters with no space; with `spaced`, single spaces too (a
   * full name), but no line break. Null in code, a code block's or an inline code mark's.
   */
  trigger(chars: string, { spaced = false }: { spaced?: boolean | undefined } = {}): { from: number; queryFrom: number; to: number; query: string } | null {
    const $pos = this.state.doc.resolve(this.pos);
    if (isInCode($pos) || $pos.marks().some((mark) => mark.type.spec.code)) return null;
    const text = this.textBefore();
    const at = text.lastIndexOf(chars);
    if (at < 0 || (at > 0 && !/[\s(]/.test(text.charAt(at - 1)))) return null;
    const query = text.slice(at + chars.length);
    if (query.length > 32 || /￼|\n|\s\s/.test(query) || (!spaced && /\s/.test(query)) || /^\s/.test(query)) return null;
    const from = this.pos - text.length + at;
    return { from, queryFrom: from + chars.length, to: this.pos, query };
  }

  /** Whether a later change made this query stale; its result will be dropped. */
  get aborted(): boolean {
    return this.abortListeners === null;
  }

  /** Call `listener` when the query is made stale, to cancel a request: `ctx.addEventListener("abort", () => controller.abort())`. */
  addEventListener(_type: "abort", listener: () => void): void {
    if (this.abortListeners) this.abortListeners.push(listener);
    else listener();
  }

  #signal: AbortSignal | null = null;

  /** An `AbortSignal` that fires when the query is stale, for `fetch(url, { signal: ctx.signal })`. One for the query, however often it is read. */
  get signal(): AbortSignal {
    if (!this.#signal) {
      const controller = new AbortController();
      this.addEventListener("abort", () => controller.abort());
      this.#signal = controller.signal;
    }
    return this.#signal;
  }
}
