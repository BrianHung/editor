import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What a source is asked about: the state, where the cursor is, and whether a key asked for it. */
export class CompletionContext {
  /** @internal */
  abortListeners: (() => void)[] | null = [];

  constructor(
    readonly state: EditorState,
    /** The cursor. */
    readonly pos: number,
    /** Whether it was asked for (⌃Space, `startCompletion`) rather than opened by typing. */
    readonly explicit: boolean,
    /** The view, when there is one. */
    readonly view?: EditorView,
  ) {}

  /** The text of the cursor's block before the cursor, with any inline node as `￼`. */
  textBefore(): string {
    const $pos = this.state.doc.resolve(this.pos);
    if (!$pos.parent.isTextblock) return "";
    return $pos.parent.textBetween(0, $pos.parentOffset, undefined, "￼");
  }

  /** The match of `expr` that ends at the cursor, in the cursor's block, or null. */
  matchBefore(expr: RegExp): { from: number; to: number; text: string } | null {
    const text = this.textBefore();
    const source = expr.source.endsWith("$") ? expr.source : `(?:${expr.source})$`;
    const found = new RegExp(source, expr.flags.replace("g", "")).exec(text);
    if (!found) return null;
    return { from: this.pos - found[0].length, to: this.pos, text: found[0] };
  }

  /**
   * The trigger (`/`, `@`, `[[`) the cursor is after, at the start of its block or after a space or
   * `(`, and the query typed since: `from` is the trigger's position, `queryFrom` where the query
   * starts. A query is at most 32 characters with no space; with `spaced`, single spaces too (a
   * full name). Null in code.
   */
  trigger(chars: string, { spaced = false }: { spaced?: boolean } = {}): { from: number; queryFrom: number; to: number; query: string } | null {
    const $pos = this.state.doc.resolve(this.pos);
    if ($pos.parent.type.spec.code) return null;
    const text = this.textBefore();
    const at = text.lastIndexOf(chars);
    if (at < 0 || (at > 0 && !/[\s(]/.test(text[at - 1]!))) return null;
    const query = text.slice(at + chars.length);
    if (query.length > 32 || /￼|\s\s/.test(query) || (!spaced && /\s/.test(query)) || /^\s/.test(query)) return null;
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

  /** An `AbortSignal` that fires when the query is stale, for `fetch(url, { signal: ctx.signal })`. */
  get signal(): AbortSignal {
    const controller = new AbortController();
    this.addEventListener("abort", () => controller.abort());
    return controller.signal;
  }
}
