import MarkdownIt, { type Token } from "markdown-it";
import { MarkdownParser } from "prosemirror-markdown";
import { Fragment, type Node } from "prosemirror-model";
import { contentRead, type Markdown } from "./markdown";

/** Markdown read as it arrives: `streamMarkdown(markdown)`. */
export interface MarkdownStream {
  /** Everything pushed so far. */
  readonly text: string;
  /** The document so far: what the last `push` or `done` returned. */
  readonly doc: Node;
  /**
   * Add the next piece of text, of any length, and get the document so far. Blocks that can no
   * longer change are the same nodes as in the last document, so a renderer that compares by
   * identity redraws only the block being written. That block reads as it will once finished: an
   * open `**` or `` ` `` is closed, a link being written shows its text, and a line that so far is
   * only a list's, quote's or heading's marker waits for its text.
   */
  push(chunk: string): Node;
  /** The text is complete: the document exactly as `Markdown.parse` reads it, finished blocks still the same nodes. */
  done(): Node;
}

/** One top-level block's tokens, and the line of the text it starts on, when markdown-it gave one. */
interface Block {
  tokens: Token[];
  line: number | null;
}

/** The top-level blocks in markdown-it's tokens: each from a token at depth 0 to where its depth is back to 0. */
function blocksOf(tokens: readonly Token[]): Block[] {
  const blocks: Block[] = [];
  let block: Block | undefined;
  let depth = 0;
  for (const token of tokens) {
    if (depth === 0 || !block) {
      block = { tokens: [], line: token.map?.[0] ?? null };
      blocks.push(block);
    }
    block.tokens.push(token);
    depth += token.nesting;
  }
  return blocks;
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
 * (`` ` ``, `~~`), or a run that could underline the line above into a heading (`--`, `==`): shown,
 * it would draw a block that the next characters take back.
 */
const UNFINISHED_LINE = /^[ \t]*(?:[-+*]|\d{1,9}[.)]?|#{1,6}|>|`{1,2}|~{1,2}|[-*_=](?:[ \t]*[-*_=])*)?[ \t]*$/;

const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

/** Whether the last of `lines` is inside a fenced code block that hasn't closed. */
function inOpenFence(lines: readonly string[]): boolean {
  let open: string | null = null;
  for (const line of lines) {
    const [, run = "", rest = ""] = FENCE.exec(line) ?? [];
    if (!run) continue;
    if (open === null) {
      // A backtick fence's info string can't have a backtick: that line is inline code.
      if (!(run[0] === "`" && rest.includes("`"))) open = run;
    } else if (run[0] === open[0] && run.length >= open.length && !rest.trim()) open = null;
  }
  return open !== null;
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
  if (!lines.length || inOpenFence(lines)) return lines.join("\n");
  // The paragraph being written: the lines after the last blank one.
  let start = lines.length;
  while (start > 0 && (lines[start - 1] ?? "").trim()) start--;
  const paragraph = lines.slice(start).join("\n");
  return [...lines.slice(0, start), closeInline(paragraph)].join("\n");
}

/**
 * A parser by `parser`'s token specs over a tokenizer that hands back the tokens it is given, so
 * tokens already made (a stream's blocks, one at a time) become nodes by the same specs.
 */
function replaying(parser: MarkdownParser): (tokens: Token[]) => Node {
  let given: Token[] = [];
  const replay = MarkdownIt();
  replay.parse = () => given;
  const replayed = new MarkdownParser(parser.schema, replay, parser.tokens);
  return (tokens) => {
    given = tokens;
    try {
      return replayed.parse("");
    } finally {
      given = [];
    }
  };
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
  private readonly fromTokens: (tokens: Token[]) => Node;

  constructor(private readonly markdown: Markdown) {
    this.fromTokens = replaying(markdown.parser);
    this.doc = this.make(Fragment.empty);
  }

  push(chunk: string): Node {
    this.text += chunk;
    let more = (this.carriage ? "\r" : "") + chunk;
    this.carriage = more.endsWith("\r");
    if (this.carriage) more = more.slice(0, -1);
    this.source += more.replace(/\r\n?/g, "\n");
    const tail = this.source.slice(this.from);
    let blocks = blocksOf(this.markdown.parser.tokenizer.parse(finishing(tail), { schema: this.markdown.schema }));
    // Every block but the last is finished: the text after it started another. Only the last is
    // parsed again as more comes.
    const last = blocks[blocks.length - 1];
    if (last && blocks.length > 1 && last.line !== null && last.line > 0) {
      for (const block of blocks.slice(0, -1)) this.settled = this.settled.append(contentRead(this.fromTokens(block.tokens)));
      this.from += lineStart(tail, last.line);
      blocks = [last];
    }
    this.doc = this.make(blocks.reduce((open, block) => open.append(contentRead(this.fromTokens(block.tokens))), Fragment.empty));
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

  /** The document of the settled blocks and `open`, filled as the schema needs; read whole where they don't make one. */
  private make(open: Fragment): Node {
    const top = this.markdown.schema.topNodeType;
    return top.createAndFill(null, this.settled.append(open)) ?? this.markdown.parse(this.text);
  }
}

/**
 * Read Markdown as it arrives, a model's reply token by token, by `markdown`'s rules:
 * `const stream = streamMarkdown(markdownOf(state)); stream.push(token)` gives the document so far,
 * and `stream.done()` the finished one, exactly as `markdown.parse` reads it. Each push parses only
 * the blocks still being written, so a long reply costs no more per token than a short one, and the
 * blocks before them stay the same nodes.
 */
export function streamMarkdown(markdown: Markdown): MarkdownStream {
  return new Stream(markdown);
}
