import { isInCode } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";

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

/** How far back from the cursor `textBefore` reads, as CodeMirror's `matchBefore` does. */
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
