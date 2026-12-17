import { markdownRules, writeContainer } from "@editor-components/markdown";
import { toggles } from "./toggle-list";

/** Toggle headings as a container holding the heading and its blocks: `:::toggle`, `## Heading`, the blocks, `:::`. */
export const defineToggleHeadingMarkdown = () =>
  markdownRules.of({
    containers: { toggle_heading: true },
    nodes: {
      toggle_heading: (state, node) => writeContainer(state, node, "toggle", {}, (inner) => inner.renderContent(node)),
    },
    tokens: { container_toggle_heading: { block: "toggle_heading" } },
    plugins: [toggles],
  });
