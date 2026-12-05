import { defineCommands, defineInputRule, defineNodeSpec, insertNode, union } from "@editor-components/core";
import { InputRule } from "prosemirror-inputrules";

/** A divider: `---` on an empty line puts one above it, the cursor staying on the line, as in Notion. */
export function defineHorizontalRule() {
  return union(
    defineNodeSpec({ name: "horizontal_rule", group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] }),
    defineCommands({ insertHorizontalRule: () => insertNode("horizontal_rule") }),
    defineInputRule(
      ({ schema }) =>
        new InputRule(/^---$/, (state, _match, start, end) => {
          const $start = state.doc.resolve(start);
          if ($start.parent.type.spec.code) return null;
          return state.tr.delete(start, end).insert($start.before(), schema.nodes.horizontal_rule!.create());
        }),
    ),
  );
}
