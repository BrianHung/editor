import { Priority, defineInputRule, deleteBackward, union, withPriority } from "@editor-components/core";
import { InputRule, ellipsis, smartQuotes, undoInputRule } from "prosemirror-inputrules";
import type { ResolvedPos } from "prosemirror-model";

/** Options for `defineTypography`: each group of rules is on unless set to `false`. */
export interface TypographyOptions {
  /** `"` and `'` become “ ” and ‘ ’, opening after a space, a bracket, a dash, a line break or at the start of a block, and closing (an apostrophe: don’t) elsewhere. */
  quotes?: boolean;
  /** `--` becomes — once the next character isn't another `-`, so `---` still makes a divider. */
  dashes?: boolean;
  /** `...` becomes …. */
  ellipsis?: boolean;
  /** `->` → and `<-` ←. */
  arrows?: boolean;
  /** `>=` ≥, `<=` ≤, `!=` ≠ and `+/-` ±. */
  math?: boolean;
  /** `(c)` ©, `(r)` ® and `(tm)` ™. */
  symbols?: boolean;
  /** `1/2` ½, `1/4` ¼ and `3/4` ¾, as a word of their own, once a space follows. */
  fractions?: boolean;
}

const rules = (pairs: [RegExp, string][]) => pairs.map(([pattern, to]) => new InputRule(pattern, to, { inCodeMark: false }));

/** Whether a quote typed at `$pos` opens: prosemirror-inputrules' rules open at the start and after a space, a bracket or a quote. */
const opensAfter = ($pos: ResolvedPos) => {
  const before = $pos.nodeBefore;
  if (!before) return false;
  if (before.type === $pos.doc.type.schema.linebreakReplacement) return true;
  return /[—–]$/.test(before.text ?? "");
};

/** Quotes that open where prosemirror-inputrules' `smartQuotes` would close them: after a dash or a line break. */
const openAfterDashOrBreak = (
  [
    ['"', "“"],
    ["'", "‘"],
  ] as const
).map(
  ([quote, open]) =>
    new InputRule(
      new RegExp(`${quote}$`),
      (state, _match, start, end) => (opensAfter(state.doc.resolve(start)) ? state.tr.insertText(open, start, end) : null),
      {
        inCodeMark: false,
      },
    ),
);

const OPENING: Record<string, string> = { '"': "“", "'": "‘" };

/** `--` and the character typed after it, which opens a quote when quotes are on. */
const dashes = (quotes: boolean) =>
  new InputRule(
    /(?<!-)--([^-])$/,
    (state, match, start, end) => {
      const next = match[1] ?? "";
      return state.tr.insertText(`—${(quotes && OPENING[next]) || next}`, start, end);
    },
    { inCodeMark: false },
  );

const groups: [Exclude<keyof TypographyOptions, "dashes">, InputRule[]][] = [
  ["quotes", [...openAfterDashOrBreak, ...smartQuotes]],
  ["ellipsis", [ellipsis]],
  [
    "arrows",
    rules([
      [/->$/, "→"],
      [/<-$/, "←"],
    ]),
  ],
  [
    "math",
    rules([
      [/>=$/, "≥"],
      [/<=$/, "≤"],
      [/!=$/, "≠"],
      [/\+\/-$/, "±"],
    ]),
  ],
  [
    "symbols",
    rules([
      [/\(c\)$/i, "©"],
      [/\(r\)$/i, "®"],
      [/\(tm\)$/i, "™"],
    ]),
  ],
  [
    "fractions",
    // Only as a word of their own, so 1/2/2026 and 11/2 stay as they are.
    rules([
      [/(?:^|\s)(1\/2)\s$/, "½"],
      [/(?:^|\s)(1\/4)\s$/, "¼"],
      [/(?:^|\s)(3\/4)\s$/, "¾"],
    ]),
  ],
];

/**
 * Typography as you type: smart quotes and apostrophes, `--` —, `...` …, `->` →, `<-` ←, `>=` ≥,
 * `<=` ≤, `!=` ≠, `+/-` ±, `(c)` ©, `(r)` ®, `(tm)` ™, and `1/2` ½, `1/4` ¼, `3/4` ¾. Turn a group
 * off with its option: `defineTypography({ quotes: false })`. Never in code, a code block or inline
 * code; Backspace right after a conversion takes it back.
 */
export function defineTypography(options: TypographyOptions = {}) {
  const on = groups.filter(([group]) => options[group] !== false).flatMap(([, group]) => group);
  // Dashes first: the character that ends a `--` is the dash's, even a quote.
  if (options.dashes !== false) on.unshift(dashes(options.quotes !== false));
  return union(defineInputRule(on), withPriority(deleteBackward.handler(undoInputRule), Priority.high));
}
