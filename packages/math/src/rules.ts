import { InputRule } from "prosemirror-inputrules";
import type { Schema } from "prosemirror-model";
import { openMathIn } from "./editing";

/** `$$x^2$$` in a line becomes inline math with the source between the dollar signs. */
export const inlineMathRule = (schema: Schema) =>
  new InputRule(/(?<!\$)\$\$([^$]+)\$\$$/, (state, match, start, end) => {
    const type = schema.nodes.math_inline!;
    const $start = state.doc.resolve(start);
    const latex = match[1]!.trim();
    if (!latex || $start.parent.type.spec.code || !$start.parent.canReplaceWith($start.index(), $start.index(), type)) return null;
    // The rule fires on the last `$`, which isn't in the document yet; `end` is where it would go.
    return state.tr.replaceWith(start, end, type.create({ latex }));
  });

/** `$$` and a space on an empty line becomes a block equation, open for editing. */
export const blockMathRule = (schema: Schema) =>
  new InputRule(/^\$\$\s$/, (state, _match, start) => {
    const type = schema.nodes.math_block!;
    const $start = state.doc.resolve(start);
    // Only a line of just `$$`: dollar signs before other text are text.
    if ($start.depth === 0 || $start.parent.type.spec.code || $start.parent.textContent !== "$$") return null;
    const from = $start.before();
    const $line = state.doc.resolve(from);
    if (!$line.parent.canReplaceWith($line.index(), $line.index() + 1, type)) return null;
    // Typed text never reaches the document: replacing the line drops the `$$` typed before the space.
    const tr = state.tr.replaceWith(from, $start.after(), type.create());
    return openMathIn(tr, from, true);
  });
