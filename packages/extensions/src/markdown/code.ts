import { markdownRules } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { defaultMarkWriter } from "./defaults";

/**
 * The backticks around `code`: more than its longest run of them, with a space inside each where
 * Markdown would take one off (code that starts and ends with one, not only spaces) or join a
 * backtick it starts or ends with to them.
 */
function fence(code: string): { open: string; close: string } {
  const ticks = "`".repeat(Math.max(0, ...[...code.matchAll(/`+/g)].map((run) => run[0].length)) + 1);
  const padded = /^`|`$/.test(code) || (code.startsWith(" ") && code.endsWith(" ") && /[^ ]/.test(code));
  return padded ? { open: `${ticks} `, close: ` ${ticks}` } : { open: ticks, close: ticks };
}

const textOf = (node: Node | null) => node?.text ?? "";

/** Inline code in backticks, as many as it needs (`fence`). */
export const defineCodeMarkdown = () =>
  markdownRules.of({
    marks: {
      code: {
        ...defaultMarkWriter("code"),
        open: (_state, _mark, parent, index) => fence(textOf(parent.maybeChild(index))).open,
        // Called with the index after the code's node.
        close: (_state, _mark, parent, index) => fence(textOf(parent.maybeChild(index - 1))).close,
      },
    },
    tokens: { code_inline: { mark: "code" } },
  });
