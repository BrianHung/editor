import { container, defineMarkdown, type MarkdownItPlugin, type Token, writeContainer } from "@editor-components/markdown";

/** A toggle's container holds a heading and its blocks (a toggle heading) or a list (a toggle list). */
export const toggles: MarkdownItPlugin = (md) => {
  md.use(container("toggle"));
  md.core.ruler.push("toggles", (state) => {
    const { tokens } = state;
    for (let i = 0, open: Token | undefined; (open = tokens[i]); i++) {
      if (open.type !== "container_toggle_open") continue;
      const { level } = open;
      const end = tokens.findIndex((token, k) => k > i && token.type === "container_toggle_close" && token.level === level);
      const close = tokens[end];
      if (!close) continue;
      const first = tokens[i + 1];
      const last = tokens[end - 1];
      if (first?.type === "heading_open") {
        open.type = "container_toggle_heading_open";
        close.type = "container_toggle_heading_close";
      } else if (first?.type === "bullet_list_open" && last?.type === "bullet_list_close" && last.level === first.level) {
        tokens.splice(end - 1, 1);
        tokens.splice(i + 1, 1);
      } else {
        // Blocks of their own: one item, its first line the summary.
        tokens.splice(end, 0, new state.Token("list_item_close", "li", -1));
        tokens.splice(i + 1, 0, new state.Token("list_item_open", "li", 1));
      }
    }
  });
};

/** Toggle lists as a container holding the list: `:::toggle`, `- ` items, `:::`. Each item's first line is its summary. */
export const defineToggleListMarkdown = () =>
  defineMarkdown({
    nodes: {
      toggle_list: (state, node, _parent, _index, serializer) =>
        writeContainer(state, serializer, node, "toggle", {}, (inner) => inner.renderList(node, "  ", () => "- ")),
    },
    tokens: { container_toggle: { block: "toggle_list" } },
    plugins: [toggles],
  });
