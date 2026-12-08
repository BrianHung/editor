import { defineMarkdown } from "@editor-components/markdown";

/** Strikethrough as GitHub's `~~`. */
export const defineStrikeMarkdown = () =>
  defineMarkdown({ marks: { strike: { open: "~~", close: "~~", mixable: true, expelEnclosingWhitespace: true } }, tokens: { s: { mark: "strike" } } });
