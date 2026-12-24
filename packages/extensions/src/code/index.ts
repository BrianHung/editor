import { Command, markItem, Prec, toggleMark, inputRule, markSpecs, union, type Extension } from "@editor-components/core";
import { markRule, markType } from "../utils/schema";
import { markdownRule } from "@editor-components/markdown/rules";
import type { Node, MarkSpec } from "prosemirror-model";

const toggleCode = Command.define({ name: "toggleCode", keys: ["Mod-e"], prec: Prec.default, fallback: toggleMark("code") });

// One object for every call, so adding the feature twice adds one spec.
const codeSpecs = { code: { excludes: "code link color", code: true, parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] } } satisfies Record<
  string,
  MarkSpec
>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Inline code: ⌘E, `` `text` `` as you type, and `code.toggle`. It keeps the text's other marks (bold
 * code stays bold), but no link; Markdown and typography typed inside it stay text.
 */
export function code(): Extension {
  return (made ??= union(
    markSpecs.of(codeSpecs),
    toggleCode.keyBinding,
    inputRule.compute([], ({ schema }) => markRule(/`([^`]+)`$/, markType(schema, "code"))),
    code.markdown,
  ));
}

/**
 * The backticks around inline code `text`: more than its longest run of them, with a space inside each where
 * Markdown would take one off (code that starts and ends with one, not only spaces) or join a
 * backtick it starts or ends with to them.
 */
function fence(text: string): { open: string; close: string } {
  const ticks = "`".repeat(Math.max(0, ...[...text.matchAll(/`+/g)].map((run) => run[0].length)) + 1);
  const padded = /^`|`$/.test(text) || (text.startsWith(" ") && text.endsWith(" ") && /[^ ]/.test(text));
  return padded ? { open: `${ticks} `, close: ` ${ticks}` } : { open: ticks, close: ticks };
}

const textOf = (node: Node | null) => node?.text ?? "";

/** Inline code in backticks, as many as it needs (`fence`). */
code.markdown = markdownRule.of({
  marks: {
    code: {
      escape: false,
      open: (_state, _mark, parent, index) => fence(textOf(parent.maybeChild(index))).open,
      // Called with the index after the code's node.
      close: (_state, _mark, parent, index) => fence(textOf(parent.maybeChild(index - 1))).close,
    },
  },
  tokens: { code_inline: { mark: "code" } },
});

/** Toggle inline code on the selection: ⌘E. Move it with `code.toggle.keys(keys)`. */
code.toggle = toggleCode;

/** Code as a menu item (`markItem`): what a toolbar, a menu or a palette offers for it, on while the selection is code. */
code.item = markItem("code", { name: "code", label: "Code", icon: "code", run: toggleCode, keys: toggleCode });
