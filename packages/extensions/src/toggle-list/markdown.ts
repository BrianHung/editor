import { container, defineMarkdown, type MarkdownItPlugin, writeContainer } from "@editor-components/markdown";
import { renderList } from "../list/markdown";

/** A toggle's container holds a heading and its blocks (a toggle heading) or a list (a toggle list). */
export const toggles: MarkdownItPlugin = (md) => {
  md.use(container("toggle"));
  md.core.ruler.push("toggles", (state) => {
    const { tokens } = state;
    for (let i = 0; i < tokens.length; i++) {
      const open = tokens[i]!;
      if (open.type !== "container_toggle_open") continue;
      let end = i + 1;
      while (end < tokens.length && !(tokens[end]!.type === "container_toggle_close" && tokens[end]!.level === open.level)) end++;
      const first = tokens[i + 1];
      if (first?.type === "heading_open") {
        open.type = "container_toggle_heading_open";
        tokens[end]!.type = "container_toggle_heading_close";
      } else if (first?.type === "bullet_list_open" && tokens[end - 1]?.type === "bullet_list_close" && tokens[end - 1]!.level === first.level) {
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
    nodes: { toggle_list: (state, node) => writeContainer(state, node, "toggle", {}, (inner) => renderList(inner, node, "  ", () => "- ")) },
    tokens: { container_toggle: { block: "toggle_list" } },
    plugins: [toggles],
  });
