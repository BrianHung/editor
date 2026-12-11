import { container, defineMarkdown, tokenAttrs, writeContainer } from "@editor-components/markdown";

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
  defineMarkdown({
    nodes: {
      callout: (state, node, _parent, _index, serializer) =>
        writeContainer(state, serializer, node, "callout", { icon: node.attrs.icon, color: node.attrs.color }, (inner) => inner.renderContent(node)),
    },
    tokens: {
      container_callout: { block: "callout", getAttrs: (token) => tokenAttrs(token) },
      alert: { block: "callout", getAttrs: (token) => ALERTS[token.markup] ?? null },
      alert_title: { ignore: true, noCloseToken: true },
    },
    plugins: [container("callout")],
  });
