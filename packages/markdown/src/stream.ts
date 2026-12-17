import type { Token } from "markdown-it";
import { Fragment, type Node } from "prosemirror-model";
import { frontMatterOf } from "./front-matter";
import { contentRead, type Markdown } from "./markdown";

/** Markdown read as it arrives: `streamMarkdown(markdown)`. */
export interface MarkdownStream {
  /** Everything pushed so far. */
  readonly text: string;
  /** The document so far: what the last `push` or `done` returned. */
  readonly doc: Node;
  /**
   * Add text and get the document so far. Finished blocks keep their nodes. The block being written
   * reads as it will once finished: an open `**`, `` ` `` or `$$` equation is closed, a link shows
   * its text, and a line that is only a marker so far is left out.
   */
  push(chunk: string): Node;
  /** End the text: the document as `Markdown.parse` reads it, finished blocks keeping their nodes. */
  done(): Node;
}

/**
 * The line each top-level block in markdown-it's tokens starts on, or null for a block a plugin made
 * without one. A list item a flat-list rule left without its list isn't one: the items of a run
 * settle together, so their numbering reads as the whole text's. Nor is a block that starts inside
 * the one before, which a plugin lifted out of it (a to-do's later paragraphs): it is that block's.
 */
function blockLines(tokens: readonly Token[]): (number | null)[] {
  const lines: (number | null)[] = [];
  let depth = 0;
  let end = 0;
  for (const token of tokens) {
    if (depth === 0 && token.type !== "list_item_open") {
      const { map } = token;
      if (!map) lines.push(null);
      else if (map[0] >= end) lines.push(map[0]);
      if (map) end = Math.max(end, map[1]);
    }
    depth += token.nesting;
  }
  return lines;
}

/** Where line `line` (from 0) of `text` starts. */
function lineStart(text: string, line: number): number {
  let at = 0;
  for (let i = 0; i < line; i++) {
    const next = text.indexOf("\n", at);
    if (next < 0) return text.length;
    at = next + 1;
  }
  return at;
}

/**
 * A last line that so far is only a block's marker (`-`, `1.`, `#`, `>`), the start of a fence
 * (`` ` ``, `~~`, `$`), or a run that could underline the line above into a heading (`--`, `==`): shown,
 * it would draw a block that the next characters take back.
 */
const UNFINISHED_LINE = /^[ \t]*(?:[-+*]|\$|\d{1,9}[.)]?|#{1,6}|>|`{1,2}|~{1,2}|[-*_=](?:[ \t]*[-*_=])*)?[ \t]*$/;

const FENCE = /^[ \t]*(`{3,}|~{3,}|\$\$)(.*)$/;

/**
 * The fence of the code block or equation the last of `lines` is inside, which hasn't closed, or
 * null. An equation (`$$`) closes on a line ending in `$$`, as @mdit/plugin-tex reads it.
 */
function openFence(lines: readonly string[]): string | null {
  let open: string | null = null;
  for (const line of lines) {
    if (open === "$$") {
      if (line.trimEnd().endsWith("$$")) open = null;
      continue;
    }
    const [, run = "", rest = ""] = FENCE.exec(line) ?? [];
    if (!run) continue;
    if (open === null) {
      // A backtick fence's info string can't have a backtick: that line is inline code. `$$x$$` is closed.
      if (run === "$$") open = rest.trimEnd().endsWith("$$") ? null : run;
      else if (!(run[0] === "`" && rest.includes("`"))) open = run;
    } else if (run[0] === open[0] && run.length >= open.length && !rest.trim()) open = null;
  }
  return open;
}

const isSpace = (char: string | undefined) => char === undefined || /\s/.test(char);
const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

/**
 * The text of a paragraph being written, as it will read once finished: a link's text while its
 * address is still coming, and every `**`, `*`, `_`, `~~` and `` ` `` it opened closed after the
 * last word, or left out while nothing follows it yet.
 */
function closeInline(text: string): string {
  let out = text;
  // `[label](https://ex` closes; a `[` with no `]` after it yet is left out, so its label reads as text.
  if (/\[[^\]\n]*\]\([^)\s]*$/.test(out)) out += ")";
  else {
    const open = out.lastIndexOf("[");
    if (open >= 0 && out.indexOf("]", open) < 0) {
      const from = out[open - 1] === "!" ? open - 1 : open;
      out = out.slice(0, from) + out.slice(open + 1);
    }
  }
  const opened: { mark: string; at: number }[] = [];
  for (let i = 0; i < out.length; ) {
    const char = out[i];
    if (char === "\\") {
      i += 2;
      continue;
    }
    if (char !== "`" && char !== "*" && char !== "_" && char !== "~") {
      i++;
      continue;
    }
    let end = i;
    while (out[end] === char) end++;
    const run = out.slice(i, end);
    const before = out[i - 1];
    const after = out[end];
    if (char === "`") {
      // A code span: to the next run of as many backticks, or open to the end.
      const close = out.indexOf(run, end);
      if (close < 0) {
        opened.push({ mark: run, at: i });
        break;
      }
      i = close + run.length;
      continue;
    }
    const at = i;
    i = end;
    if (char === "~" && run.length < 2) continue;
    // Inside a word, `_` is a letter: snake_case.
    if (char === "_" && isWord(before) && isWord(after)) continue;
    // A list item's `*` at the start of a line.
    if (char === "*" && after === " " && !out.slice(out.lastIndexOf("\n", at - 1) + 1, at).trim()) continue;
    const top = opened[opened.length - 1];
    if (top && top.mark[0] === char && !isSpace(before)) {
      opened.pop();
      continue;
    }
    if (!isSpace(after) || after === undefined) opened.push({ mark: char === "~" ? "~~" : run.slice(0, 3), at });
  }
  // Innermost first: each closes after the last word, or goes while nothing follows it.
  for (const { mark, at } of opened.reverse()) {
    if (!out.slice(at + mark.length).trim()) out = out.slice(0, at) + out.slice(at + mark.length);
    else out = out.trimEnd() + mark;
  }
  return out;
}

/** The unfinished end of `text` as it will read once finished: see `MarkdownStream.push`. */
function finishing(text: string): string {
  const lines = text.split("\n");
  if (UNFINISHED_LINE.test(lines[lines.length - 1] ?? "")) lines.pop();
  const fence = lines.length ? openFence(lines) : null;
  // markdown-it closes a code block at the end of the text, but an equation only on its `$$`.
  if (fence === "$$") return [...lines, "$$"].join("\n");
  if (!lines.length || fence) return lines.join("\n");
  // The paragraph being written: the lines after the last blank one.
  let start = lines.length;
  while (start > 0 && (lines[start - 1] ?? "").trim()) start--;
  const paragraph = lines.slice(start).join("\n");
  return [...lines.slice(0, start), closeInline(paragraph)].join("\n");
}

class Stream implements MarkdownStream {
  text = "";
  doc: Node;
  /** The text with markdown-it's line breaks (`\n`), as it parses it; a `\r` at the end waits to see if a `\n` follows. */
  private source = "";
  private carriage = false;
  /** Where the blocks still being written start in `source`. */
  private from = 0;
  /** The blocks before `from`, which nothing after can change. */
  private settled = Fragment.empty;

  constructor(private readonly markdown: Markdown) {
    this.doc = this.make(Fragment.empty);
  }

  push(chunk: string): Node {
    this.text += chunk;
    let more = (this.carriage ? "\r" : "") + chunk;
    this.carriage = more.endsWith("\r");
    if (this.carriage) more = more.slice(0, -1);
    this.source += more.replace(/\r\n?/g, "\n");
    if (!this.from) {
      // Front matter is for the rules to read at `done`, as `parse` reads it, never a rule and a
      // heading: it is skipped once closed, and nothing shows while it may still be open.
      const lines = this.source.slice(0, this.source.lastIndexOf("\n") + 1);
      const head = frontMatterOf(lines);
      if (head) this.from = head.end;
      else if (lines ? frontMatterOf(`${lines}---\n`) : "---".startsWith(this.source)) return this.doc;
    }
    const tail = this.source.slice(this.from);
    let open = finishing(tail);
    // Every block but the last is finished: the text after it started another. They are read once,
    // as written, and only the last is read again as more comes.
    const lines = blockLines(this.markdown.parser.tokenizer.parse(open, { schema: this.markdown.schema }));
    const last = lines[lines.length - 1];
    if (lines.length > 1 && last) {
      const at = lineStart(tail, last);
      this.settled = this.settled.append(this.read(tail.slice(0, at)));
      this.from += at;
      open = open.slice(lineStart(open, last));
    }
    this.doc = this.make(this.read(open));
    return this.doc;
  }

  done(): Node {
    // Read whole, as Markdown.parse does: what the stream read a block at a time can't differ from it
    // (a reference defined after the link that uses it). Blocks that read the same stay the nodes they were.
    const whole = this.markdown.parse(this.text);
    const kept: Node[] = [];
    whole.forEach((node, _, i) => {
      const before = this.doc.maybeChild(i);
      kept.push(before?.eq(node) ? before : node);
    });
    this.doc = whole.type.create(whole.attrs, kept, whole.marks);
    return this.doc;
  }

  /** The blocks `text` reads as. */
  private read(text: string): Fragment {
    return contentRead(this.markdown.parser.parse(text, { schema: this.markdown.schema }));
  }

  /** The document of the settled blocks and `open`, filled as the schema needs; read whole where they don't make one. */
  private make(open: Fragment): Node {
    const top = this.markdown.schema.topNodeType;
    return top.createAndFill(null, this.settled.append(open)) ?? this.markdown.parse(this.text);
  }
}

/**
 * Read Markdown as it arrives, a model's reply token by token. Each push reads only the block still
 * being written, so a long reply costs no more per token than a short one.
 */
export function streamMarkdown(markdown: Markdown): MarkdownStream {
  return new Stream(markdown);
}
