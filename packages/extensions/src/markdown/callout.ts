import { container, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown";
import { calloutAttrsOf } from "@editor-components/extensions/callout";

/** GitHub's alerts (`> [!NOTE]`) as callouts: each kind's icon and color. */
const ALERTS: Record<string, { icon: string; color: string }> = {
  note: { icon: "ℹ️", color: "blue" },
  tip: { icon: "💡", color: "green" },
  important: { icon: "❗", color: "purple" },
  warning: { icon: "⚠️", color: "yellow" },
  caution: { icon: "🛑", color: "red" },
};

/**
 * Callouts as a container with their icon and color: `:::callout{icon="💡" color="gray"}`, the
 * blocks, then `:::`. GitHub's alerts (`> [!TIP]`) read as callouts too.
 */
export const defineCalloutMarkdown = () =>
  markdownRules.of({
    containers: { callout: true },
    nodes: {
      callout: (state, node) => writeContainer(state, node, "callout", calloutAttrsOf(node), (inner) => inner.renderContent(node)),
    },
    tokens: {
      container_callout: { block: "callout", getAttrs: (token) => tokenAttrs(token) },
      alert: { block: "callout", getAttrs: (token) => ALERTS[token.markup] ?? null },
      alert_title: { ignore: true, noCloseToken: true },
    },
    plugins: [container("callout")],
  });
