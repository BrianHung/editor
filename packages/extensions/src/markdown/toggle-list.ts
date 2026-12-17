import { closingToken, container, markdownRules, type MarkdownItPlugin, type Token, writeContainer } from "@editor-components/markdown";

/**
 * A toggle's container holds a heading and its blocks (a toggle heading) or a list (a toggle list):
 * the list's own tokens go, and blocks of their own are made one item, its first line the summary.
 * One pass over the tokens finds each toggle's close (`closingToken`), and a second writes them out
 * with the changes, so a document of many toggles reads in linear time.
 */
export const toggles: MarkdownItPlugin = (md) => {
  md.use(container("toggle"));
  md.core.ruler.push("toggles", (state) => {
    const { tokens } = state;
    const dropped = new Set<number>();
    // Tokens to put in before the one at an index.
    const added = new Map<number, Token[]>();
    const add = (at: number, token: Token) => added.set(at, [...(added.get(at) ?? []), token]);
    tokens.forEach((open, i) => {
      if (open.type !== "container_toggle_open") return;
      const end = closingToken(tokens, i);
      const close = tokens[end];
      if (close?.type !== "container_toggle_close") return;
      const first = tokens[i + 1];
      const last = tokens[end - 1];
      if (first?.type === "heading_open") {
        open.type = "container_toggle_heading_open";
        close.type = "container_toggle_heading_close";
      } else if (first?.type === "bullet_list_open" && last?.type === "bullet_list_close" && last.level === first.level) {
        dropped.add(i + 1).add(end - 1);
      } else {
        add(i + 1, new state.Token("list_item_open", "li", 1));
        add(end, new state.Token("list_item_close", "li", -1));
      }
    });
    if (!dropped.size && !added.size) return;
    const out: Token[] = [];
    tokens.forEach((token, i) => {
      out.push(...(added.get(i) ?? []));
      if (!dropped.has(i)) out.push(token);
    });
    state.tokens = out;
  });
};

/** Toggle lists as a container holding the list: `:::toggle`, `- ` items, `:::`. Each item's first line is its summary. */
export const defineToggleListMarkdown = () =>
  markdownRules.of({
    containers: { toggle_list: true },
    nodes: {
      toggle_list: (state, node) => writeContainer(state, node, "toggle", {}, (inner) => inner.renderList(node, "  ", () => "- ")),
    },
    tokens: { container_toggle: { block: "toggle_list" } },
    plugins: [toggles],
  });
