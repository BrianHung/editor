import { expect, test } from "vitest";
import { createState, nodeSpecs, phrase, phrases, Prec, union } from "../src";

const base = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

test("phrases: English by default, highest wins, $n fills in", () => {
  // a phrase is its English until a translation has it, the highest translation wins, and $n takes the arguments
  const english = createState(base);
  expect(phrase(english, "$1 of $2", 3, 12)).toBe("3 of 12");
  const state = createState(union(base, phrases.of({ "$1 of $2": "$1 von $2", Find: "Suchen" }), Prec.high(phrases.of({ Find: "Finden" }))));
  expect(phrase(state, "Find")).toBe("Finden");
  expect(phrase(state, "$1 of $2", 3, 12)).toBe("3 von 12");
  expect(phrase(state, "Replace")).toBe("Replace");
  // A lone `$` is `$1`, `$$` a dollar sign, and a marker past the arguments stays.
  expect(phrase(state, "$ costs $$$2", 1)).toBe("1 costs $$2");
  // A key on Object's prototype is no translation.
  expect(phrase(state, "toString")).toBe("toString");
});
