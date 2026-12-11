import { container as mditContainer } from "@mdit/plugin-container";
import MarkdownIt, { type StateCore, type Token } from "markdown-it";
import { MarkdownSerializer, type MarkdownSerializerState } from "prosemirror-markdown";
import type { Node } from "prosemirror-model";
import type { MarkdownItPlugin, NodeSerializer } from "./rules";

/*
 * The syntax for what Markdown has none for, shared by the packages' rules:
 *
 * - Blocks are containers, the generic directive syntax remark-directive and markdown-it's
 *   containers read: `:::callout{icon="💡"}`, the body, then `:::`. A container holding another
 *   has a longer fence (`::::columns`).
 * - Inline content is the HTML element the node already writes: `<u>`, `<sub>`, a mention's
 *   `<span data-node="mention">`. GitHub and other renderers show it as HTML.
 */

let utils: ReturnType<typeof MarkdownIt>["utils"] | undefined;
const util = () => (utils ??= MarkdownIt().utils);

/** A value escaped for a quoted attribute: HTML's escapes, and `}` and line breaks as references, so it stays inside its braces and line. */
const escapeValue = (value: string) => util().escapeHtml(value).replace(/}/g, "&#125;").replace(/`/g, "&#96;").replace(/\n/g, "&#10;");

/** A value an attribute is written with: a string or number as it is, `true` as the bare name, and `false`, `null` and `undefined` left out. */
export type AttrValue = string | number | boolean | null | undefined;

/** Attributes as a container writes them after its name: `{icon="💡" wrap}`, or "" for none. */
export function formatAttrs(attrs: Readonly<Record<string, AttrValue>>): string {
  const parts: string[] = [];
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) parts.push(name);
    else if (value !== false && value !== null && value !== undefined) parts.push(`${name}="${escapeValue(String(value))}"`);
  }
  return parts.length ? `{${parts.join(" ")}}` : "";
}

const ATTR = /([\w-]+)(?:="([^"]*)"|=([^\s"}]+))?/g;

/** The attributes in `{icon="💡" wrap}`, each a string ("" for a bare name), or none for text without braces. */
export function parseAttrs(text: string): Record<string, string> {
  const inside = /\{([^}]*)\}\s*$/.exec(text)?.[1] ?? "";
  const out: Record<string, string> = {};
  for (const [, name = "", quoted, bare] of inside.matchAll(ATTR)) out[name] = util().unescapeAll(quoted ?? bare ?? "");
  return out;
}

/** An HTML start tag: `htmlTag("span", { "data-node": "mention", "data-id": "u1" })` is `<span data-node="mention" data-id="u1">`. */
export function htmlTag(tag: string, attrs: Readonly<Record<string, AttrValue>> = {}): string {
  let out = `<${tag}`;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) out += ` ${name}`;
    else if (value !== false && value !== null && value !== undefined) out += ` ${name}="${escapeValue(String(value))}"`;
  }
  return `${out}>`;
}

/** A token's attributes as a record: `{ src: "…" }`. */
export const tokenAttrs = (token: Token): Record<string, string> => Object.fromEntries((token.attrs ?? []).map(([name, value]) => [name, String(value)]));

/** The index of the token that closes the one at `open`. */
function closing(tokens: readonly Token[], open: number): number {
  const level = tokens[open]?.level;
  const end = tokens.findIndex((token, i) => i > open && token.level === level && token.nesting === -1);
  return end < 0 ? tokens.length - 1 : end;
}

const nameOf = (params: string) => /^\s*([\w-]+)/.exec(params)?.[1];

const containers = new Map<string, MarkdownItPlugin>();

/**
 * A markdown-it plugin reading `:::name{attrs}`, the body, and `:::` as `container_<name>_open` and
 * `container_<name>_close` tokens, with the attributes on the opening one. One plugin per name, so
 * two rules asking for the same name share it.
 */
export function container(name: string): MarkdownItPlugin {
  let plugin = containers.get(name);
  if (!plugin) {
    plugin = (md) => {
      md.use(mditContainer, { name, validate: (params: string) => nameOf(params) === name });
      md.core.ruler.push(`container_${name}_attrs`, (state) => {
        for (const token of state.tokens) if (token.type === `container_${name}_open`) token.attrs = Object.entries(parseAttrs(token.info));
      });
    };
    containers.set(name, plugin);
  }
  return plugin;
}

/** An inline token joining the inline content of `inlines`, a line break between each. */
function joinInline(state: StateCore, inlines: readonly Token[]): Token {
  const joined = new state.Token("inline", "", 0);
  joined.content = inlines.map((t) => t.content).join("\n");
  joined.children = inlines.flatMap((t, i) => [...(i ? [new state.Token("softbreak", "br", 0)] : []), ...(t.children ?? [])]);
  return joined;
}

const leaves = new Map<string, MarkdownItPlugin>();

/**
 * A container for a block whose content is a caption, or nothing (`caption: false`): `:::video{src="…"}`,
 * its caption as the body, then `:::`. It reads as `container_<name>_open`, one inline token with the
 * caption's words, and `container_<name>_close`, or with no caption as one `container_<name>` token.
 */
export function leafContainer(name: string, { caption = true }: { caption?: boolean } = {}): MarkdownItPlugin {
  const key = `${name}:${caption}`;
  let plugin = leaves.get(key);
  if (!plugin) {
    plugin = (md) => {
      md.use(container(name));
      md.core.ruler.push(`container_${name}_leaf`, (state) => {
        const { tokens } = state;
        for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
          if (token.type !== `container_${name}_open`) continue;
          const end = closing(tokens, i);
          const inlines = tokens.slice(i + 1, end).filter((t) => t.type === "inline");
          if (caption) tokens.splice(i + 1, end - i - 1, joinInline(state, inlines));
          else {
            token.type = `container_${name}`;
            token.nesting = 0;
            tokens.splice(i + 1, end - i);
          }
        }
      });
    };
    leaves.set(key, plugin);
  }
  return plugin;
}

const VOID = new Set(["br", "img", "hr", "wbr"]);
const START = /^<([a-zA-Z][\w-]*)((?:\s+[^\s"'=<>/`]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>$/;
const HTML_ATTR = /([^\s"'=<>/`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** An inline HTML start tag's name and attributes, and whether it closes itself. */
function startTag(html: string): { tag: string; attrs: Record<string, string>; empty: boolean } | null {
  const [, name, list = "", close] = START.exec(html.trim()) ?? [];
  if (!name) return null;
  const attrs: Record<string, string> = {};
  for (const [, attr = "", a, b, c] of list.matchAll(HTML_ATTR)) attrs[attr.toLowerCase()] = util().unescapeAll(a ?? b ?? c ?? "");
  const tag = name.toLowerCase();
  return { tag, attrs, empty: !!close || VOID.has(tag) };
}

const endTag = (html: string) => /^<\/([a-zA-Z][\w-]*)\s*>$/.exec(html.trim())?.[1]?.toLowerCase();

/** Options for `htmlElement`. */
export interface HtmlElementOptions {
  /** The element is one node with no content, such as a mention: one `name` token, its text as the token's `content`. */
  atom?: boolean;
}

/**
 * A markdown-it plugin reading inline HTML elements that `match` as tokens: `<u>…</u>` as
 * `<name>_open` and `<name>_close`, an empty element (`<br>`, `<img>`) or an atom as one `<name>`
 * token. The element's attributes are on the token. An element left open stays HTML.
 */
export function htmlElement(
  name: string,
  match: (tag: string, attrs: Readonly<Record<string, string>>) => boolean,
  { atom = false }: HtmlElementOptions = {},
): MarkdownItPlugin {
  const rewrite = (children: Token[]) => {
    for (let i = 0, token: Token | undefined; (token = children[i]); i++) {
      if (token.type !== "html_inline") continue;
      const start = startTag(token.content);
      if (!start || !match(start.tag, start.attrs)) continue;
      token.attrs = Object.entries(start.attrs);
      token.tag = start.tag;
      if (start.empty) {
        token.type = name;
        continue;
      }
      let depth = 0;
      const end = children.findIndex((t, j) => {
        if (j <= i || t.type !== "html_inline") return false;
        if (startTag(t.content)?.tag === start.tag) depth++;
        else if (endTag(t.content) === start.tag && depth-- === 0) return true;
        return false;
      });
      const close = children[end];
      if (!close) continue;
      if (atom) {
        token.type = name;
        token.content = children
          .slice(i + 1, end)
          .map((t) => (t.type === "softbreak" ? " " : t.content))
          .join("");
        children.splice(i + 1, end - i);
      } else {
        token.type = `${name}_open`;
        token.nesting = 1;
        close.type = `${name}_close`;
        close.nesting = -1;
      }
    }
  };
  return (md) => {
    md.core.ruler.push(`html_${name}`, (state) => {
      for (const token of state.tokens) if (token.children) rewrite(token.children);
    });
  };
}

/** The serializer writing into each state, for `renderToString` to make another like it. */
const writers = new WeakMap<MarkdownSerializerState, MarkdownSerializer>();

/** @internal `serializer`'s node writers, each noting the state it writes into as `serializer`'s. */
export function noteWriters(nodes: Readonly<Record<string, NodeSerializer>>, serializer: () => MarkdownSerializer): Record<string, NodeSerializer> {
  const noted: Record<string, NodeSerializer> = {};
  for (const [name, write] of Object.entries(nodes))
    noted[name] = (state, node, parent, index) => {
      writers.set(state, serializer());
      write(state, node, parent, index);
    };
  return noted;
}

/**
 * What `write` puts in a fresh serializer state that shares `state`'s rules, as a string: `node`
 * written by `write` in place of its own rule, alone in a document of its own.
 */
export function renderToString(state: MarkdownSerializerState, node: Node, write: (state: MarkdownSerializerState) => void): string {
  const serializer = writers.get(state);
  if (!serializer) throw new Error("renderToString takes a state that a Markdown serializer is writing into.");
  const own = serializer.nodes[node.type.name];
  const alone = new MarkdownSerializer(
    {
      ...serializer.nodes,
      [node.type.name]: (inner, n, parent, index) => {
        if (n !== node) return own?.(inner, n, parent, index);
        writers.set(inner, serializer);
        write(inner);
      },
    },
    serializer.marks,
    state.options,
  );
  return alone.serialize(node.type.schema.topNodeType.create(null, node));
}

/**
 * Write `node` as a container: `:::name{attrs}`, what `body` writes, and `:::`. The fence is longer
 * than any inside it, so containers nest.
 */
export function writeContainer(
  state: MarkdownSerializerState,
  node: Node,
  name: string,
  attrs: Readonly<Record<string, AttrValue>>,
  body?: (state: MarkdownSerializerState) => void,
): void {
  const inner = body ? renderToString(state, node, body).replace(/\s+$/, "") : "";
  let longest = 2;
  for (const [, colons = ""] of inner.matchAll(/^ *(:{3,})/gm)) longest = Math.max(longest, colons.length);
  const fence = ":".repeat(longest + 1);
  state.write(`${fence}${name}${formatAttrs(attrs)}\n`);
  if (inner) state.text(inner, false);
  state.ensureNewLine();
  state.write(fence);
  state.closeBlock(node);
}
