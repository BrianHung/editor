import { markdownRules, htmlElement, htmlTag } from "@editor-components/markdown/rules";
import { dataAttr, OPTIONAL } from "./attrs";
import type { MentionsOptions } from "./index";
import { defaultMentionKinds, mentionAttrsOf, mentionText } from "./schema";

const element = htmlElement("html_mention", (tag, attrs) => tag === "span" && attrs["data-node"] === "mention", { atom: true });

export const mentionsMarkdown = ({ kinds = defaultMentionKinds }: Pick<MentionsOptions, "kinds"> = {}) =>
  markdownRules.of({
    nodes: {
      mention: (state, node) => {
        const attrs = mentionAttrsOf(node);
        const data = Object.fromEntries(OPTIONAL.map((name) => [dataAttr(name), attrs[name]]));
        const open = htmlTag("span", { "data-node": "mention", "data-id": attrs.id, "data-kind": attrs.kind, "data-label": attrs.label, ...data });
        state.text(`${open}${state.esc(mentionText(attrs, kinds))}</span>`, false);
      },
    },
    tokens: {
      html_mention: {
        node: "mention",
        getAttrs: (token) => ({
          id: token.attrGet("data-id") ?? "",
          kind: token.attrGet("data-kind") ?? "person",
          label: token.attrGet("data-label") ?? token.content,
          ...Object.fromEntries(OPTIONAL.map((name) => [name, token.attrGet(dataAttr(name))])),
        }),
      },
    },
    plugins: [element],
  });
