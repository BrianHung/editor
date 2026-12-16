import type { StateCore, Token } from "markdown-it";
import type { MarkdownParser, ParseSpec } from "prosemirror-markdown";
import type { Mark, Schema } from "prosemirror-model";
import type { MarkdownItPlugin } from "./rules";

/** Whether a parse spec's node or mark is in the schema. */
export const inSchema = (schema: Schema, spec: ParseSpec) =>
  (!spec.block || !!schema.nodes[spec.block]) && (!spec.node || !!schema.nodes[spec.node]) && (!spec.mark || !!schema.marks[spec.mark]);

/** The token types prosemirror-markdown handles for `tokens`, as it names them. */
function handledTypes(tokens: Readonly<Record<string, ParseSpec>>): Set<string> {
  const handled = new Set(["text", "inline", "softbreak"]);
  for (const [type, spec] of Object.entries(tokens)) {
    const single = spec.noCloseToken || type === "code_inline" || type === "code_block" || type === "fence";
    if ((spec.block || spec.mark || spec.ignore) && !single) handled.add(`${type}_open`).add(`${type}_close`);
    else handled.add(type);
  }
  return handled;
}

/** A markdown-it plugin that keeps what no rule reads as text, and drops HTML comments. */
export function unknownTokens(schema: Schema, tokens: Readonly<Record<string, ParseSpec>>): MarkdownItPlugin {
  const handled = handledTypes(tokens);
  const textblockOpens = new Set(
    Object.entries(tokens)
      .filter(([, spec]) => spec.block && schema.nodes[spec.block]?.isTextblock)
      .map(([type]) => `${type}_open`),
  );
  const make = (state: StateCore, type: string, tag: string, nesting: -1 | 0 | 1, content = "") => {
    const token = new state.Token(type, tag, nesting);
    token.content = content;
    return token;
  };
  const text = (state: StateCore, content: string) => make(state, "text", "", 0, content);
  const paragraph = (state: StateCore, inline: Token) => [make(state, "paragraph_open", "p", 1), inline, make(state, "paragraph_close", "p", -1)];
  const inlineChildren = (state: StateCore, children: Token[]) =>
    children.flatMap((t) => (handled.has(t.type) ? [t] : t.nesting === 0 && t.content ? [text(state, t.markup + t.content + t.markup)] : []));
  return (md) => {
    md.core.ruler.push("unknown_tokens", (state) => {
      const out: Token[] = [];
      // A table the schema has no node for, as its Markdown, a paragraph a row, as a pasted one comes in.
      let rows: string[][] | null = null;
      for (const token of state.tokens) {
        if (rows) {
          if (token.type === "tr_open") rows.push([]);
          else if (token.type === "inline") rows.at(-1)?.push(token.content.replaceAll("|", "\\|"));
          else if (token.type === "table_close") {
            const [head = [], ...body] = rows;
            for (const cells of [head, head.map(() => "-"), ...body]) {
              const row = `| ${cells.join(" | ")} |`;
              const inline = make(state, "inline", "", 0, row);
              inline.children = [text(state, row)];
              out.push(...paragraph(state, inline));
            }
            rows = null;
          }
        } else if (token.type === "table_open" && !handled.has("table_open")) rows = [];
        else if (token.type === "inline") {
          token.children = inlineChildren(state, token.children ?? []);
          const before = out[out.length - 1];
          out.push(...(before && textblockOpens.has(before.type) ? [token] : paragraph(state, token)));
        } else if (handled.has(token.type)) out.push(token);
        else if (token.nesting !== 0 || !token.content.trim() || /^\s*<!--[\s\S]*-->\s*$/.test(token.content)) continue;
        else if (handled.has("fence")) {
          const fence = make(state, "fence", "code", 0, token.content);
          fence.info = token.type === "html_block" ? "html" : token.info;
          out.push(fence);
        } else {
          const inline = make(state, "inline", "", 0, token.content);
          inline.children = [text(state, token.content.replace(/\n$/, ""))];
          out.push(...paragraph(state, inline));
        }
      }
      state.tokens = out;
    });
  };
}

/**
 * A markdown-it plugin that puts a task item's box on its `list_item_open` token, as its `task`
 * attribute, `"checked"` or `"unchecked"`, and takes the box out of its text, right after
 * `@mdit/plugin-tasklist` reads it: every rule after reads a task by its item, whatever order the
 * rules are added in. An item that is only a box (`- [ ]`) is an empty task, which the plugin wants
 * text after; an empty to-do is written that way.
 */
export const taskItems: MarkdownItPlugin = (md) => {
  md.core.ruler.after("task_list", "task_items", (state) => {
    const { tokens } = state;
    for (let i = 2; i < tokens.length; i++) {
      const inline = tokens[i];
      const item = tokens[i - 2];
      if (inline?.type !== "inline" || tokens[i - 1]?.type !== "paragraph_open" || item?.type !== "list_item_open") continue;
      const [box, ...rest] = inline.children ?? [];
      const alone = /^\[([ xX])\]$/.exec(inline.content);
      if (box?.type === "checkbox_input") {
        item.attrSet("task", box.attrGet("checked") === null ? "unchecked" : "checked");
        inline.children = rest;
      } else if (alone) {
        item.attrSet("task", alone[1] === " " ? "unchecked" : "checked");
        inline.children = [];
      }
    }
  });
};

/** A parse state's open node, whose marks the next text gets. */
interface ParseFrame {
  marks: readonly Mark[];
}
/** What a `MarkdownParser` calls for each token (`@internal` in prosemirror-markdown's types). */
type TokenHandler = (state: { top(): ParseFrame }, token: Token, tokens: Token[], index: number) => void;

/** `parser`'s token handlers, which prosemirror-markdown's types leave out (`@internal`). */
const handlersOf = (parser: MarkdownParser) => (parser as unknown as { tokenHandlers: Record<string, TokenHandler> }).tokenHandlers;

/**
 * Has `parser` put back, where a mark's token closes, the marks it excluded where it opened.
 * prosemirror-markdown opens a mark with `addToSet`, which drops the marks it excludes, and closes it
 * with `removeFromSet`, which doesn't restore them: inline code (`excludes: "_"`) in bold read the
 * rest of the bold as plain text (`**Run `npm i` first**`).
 */
export function restoreExcludedMarks(parser: MarkdownParser, tokens: Readonly<Record<string, ParseSpec>>): void {
  const { schema } = parser;
  const handlers = handlersOf(parser);
  // The marks each open token dropped, innermost last, per parse.
  const dropped = new WeakMap<object, (readonly Mark[])[]>();
  const open =
    (handle: TokenHandler): TokenHandler =>
    (state, ...rest) => {
      const before = state.top().marks;
      handle(state, ...rest);
      const after = state.top().marks;
      const stack = dropped.get(state) ?? [];
      dropped.set(state, stack);
      stack.push(before.filter((mark) => !mark.isInSet(after)));
    };
  const close =
    (handle: TokenHandler): TokenHandler =>
    (state, ...rest) => {
      handle(state, ...rest);
      const top = state.top();
      for (const mark of dropped.get(state)?.pop() ?? []) top.marks = mark.addToSet(top.marks);
    };
  const wrap = (type: string, around: (handle: TokenHandler) => TokenHandler) => {
    const handle = handlers[type];
    if (handle) handlers[type] = around(handle);
  };
  for (const [type, spec] of Object.entries(tokens)) {
    const markType = spec.mark ? schema.marks[spec.mark] : undefined;
    if (!markType || !Object.values(schema.marks).some((other) => other !== markType && markType.excludes(other))) continue;
    if (spec.noCloseToken || type === "code_inline") wrap(type, (handle) => close(open(handle)));
    else {
      wrap(`${type}_open`, open);
      wrap(`${type}_close`, close);
    }
  }
}
