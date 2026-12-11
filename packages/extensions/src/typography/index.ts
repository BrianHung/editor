import { defineInputRule } from "@editor-components/core";
import { InputRule, ellipsis, smartQuotes } from "prosemirror-inputrules";
import type { ResolvedPos } from "prosemirror-model";

/**
 * Options for `defineTypography`. The groups Notion has are on unless set to `false`; guillemets,
 * multiplication and superscripts, which it doesn't have, are off unless set to `true`.
 */
export interface TypographyOptions {
  /**
   * `"` and `'` become “ ” and ‘ ’: opening at the start of a block and after a space, a bracket, a
   * dash, a line break or CJK punctuation; after a CJK letter, opening unless one is open; closing
   * elsewhere, so an apostrophe is ’ (don’t, ’90s).
   */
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
  /** `<<` « and `>>` ». Off by default. */
  guillemets?: boolean;
  /**
   * `x` between two numbers ×, as the second number's first digit is typed: `2x3` 2×3, `4 x 4`
   * 4 × 4, `1.5x2` 1.5×2. Never in a word (`a2x3`, `v1x2`) nor a hex number (`0x1F`). Off by default.
   */
  multiplication?: boolean;
  /** `^2` ² and `^3` ³. Off by default. */
  superscripts?: boolean;
}

const rules = (pairs: [RegExp, string][]) => pairs.map(([pattern, to]) => new InputRule(pattern, to, { inCodeMark: false }));

/** The opening quote of each straight one. */
const OPENING = { '"': "“", "'": "‘" } as const;
/** The closing quote of each opening one. */
const CLOSING = { "“": "”", "‘": "’" } as const;
type Straight = keyof typeof OPENING;
const isStraight = (char: string): char is Straight => char in OPENING;

/**
 * Where a quote opens that prosemirror-inputrules' `smartQuotes` would close, after: an em or en
 * dash, CJK punctuation and full-width brackets (`他说：“` `（“`), and an ideographic space.
 */
const OPENS_AFTER = /[—–\u3000、。〈《「『【〔〖〘〚〝！（，：；？［｛]$/;
/** Han, kana and Hangul, which are written with no space before a quote. */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]$/u;

/**
 * Whether a quote typed at `$pos` opens where `smartQuotes` would close it. After a line break, a
 * dash or CJK punctuation it opens. Straight after a CJK letter there is no space to go by
 * (`他说"你好"`), so it opens unless one of its kind is open earlier in the block, and then closes it.
 */
function opensAt($pos: ResolvedPos, quote: Straight): boolean {
  const before = $pos.nodeBefore;
  if (!before) return false;
  if (before.type === $pos.doc.type.schema.linebreakReplacement) return true;
  const text = before.text ?? "";
  if (OPENS_AFTER.test(text)) return true;
  if (!CJK.test(text)) return false;
  const open = OPENING[quote];
  const block = $pos.parent.textBetween(0, $pos.parentOffset, undefined, "\ufffc");
  return block.lastIndexOf(open) <= block.lastIndexOf(CLOSING[open]);
}

/** Quotes that open where prosemirror-inputrules' `smartQuotes` would close them; it handles the rest. */
const openingQuotes = (['"', "'"] as const).map(
  (quote) =>
    new InputRule(
      new RegExp(`${quote}$`),
      (state, _match, start, end) => (opensAt(state.doc.resolve(start), quote) ? state.tr.insertText(OPENING[quote], start, end) : null),
      { inCodeMark: false },
    ),
);

/**
 * An apostrophe for the century left out, as in ’90s: typed after a space, `'` opened (‘90), and the
 * `s` of a decade turns it round.
 */
const decade = new InputRule(/‘(\d\ds)$/, (state, match, start, end) => state.tr.insertText(`’${match[1] ?? ""}`, start, end), {
  inCodeMark: false,
});

/** `--` and the character typed after it, which opens a quote when quotes are on. */
const dashes = (quotes: boolean) =>
  new InputRule(
    /(?<!-)--([^-])$/,
    (state, match, start, end) => {
      const next = match[1] ?? "";
      return state.tr.insertText(`—${quotes && isStraight(next) ? OPENING[next] : next}`, start, end);
    },
    { inCodeMark: false },
  );

/** A letter, digit or underscore: a number after one is part of a word. */
const WORD = /[\p{L}\p{N}_]/u;

/**
 * `x` between two numbers, with a space on both sides or neither, as the second's first digit is
 * typed. A number straight after a letter or digit is in a word (`a2x3`), except after Han, kana or
 * Hangul, which are written without spaces (`尺寸2x3`). `0x` starts a hex number, so it stays.
 */
const multiplication = new InputRule(
  /(^|.)(\d+(?:[.,]\d+)?)( ?)x\3(\d)$/u,
  (state, match, start, end) => {
    const [, before = "", left = "", space = "", digit = ""] = match;
    if ((WORD.test(before) && !CJK.test(before)) || (left === "0" && !space)) return null;
    return state.tr.insertText(`${left}${space}×${space}${digit}`, start + before.length, end);
  },
  { inCodeMark: false },
);

/** The groups, each with whether it is on when its option isn't given. */
const groups: [Exclude<keyof TypographyOptions, "dashes">, boolean, InputRule[]][] = [
  ["quotes", true, [...openingQuotes, ...smartQuotes, decade]],
  ["ellipsis", true, [ellipsis]],
  [
    "arrows",
    true,
    rules([
      [/->$/, "→"],
      [/<-$/, "←"],
    ]),
  ],
  [
    "math",
    true,
    rules([
      [/>=$/, "≥"],
      [/<=$/, "≤"],
      [/!=$/, "≠"],
      [/\+\/-$/, "±"],
    ]),
  ],
  [
    "symbols",
    true,
    rules([
      [/\(c\)$/i, "©"],
      [/\(r\)$/i, "®"],
      [/\(tm\)$/i, "™"],
    ]),
  ],
  [
    "fractions",
    true,
    // Only as a word of their own, so 1/2/2026 and 11/2 stay as they are.
    rules([
      [/(?:^|\s)(1\/2)\s$/, "½"],
      [/(?:^|\s)(1\/4)\s$/, "¼"],
      [/(?:^|\s)(3\/4)\s$/, "¾"],
    ]),
  ],
  [
    "guillemets",
    false,
    rules([
      [/<<$/, "«"],
      [/>>$/, "»"],
    ]),
  ],
  ["multiplication", false, [multiplication]],
  [
    "superscripts",
    false,
    rules([
      [/\^2$/, "²"],
      [/\^3$/, "³"],
    ]),
  ],
];

/**
 * Typography as you type: smart quotes and apostrophes, `--` —, `...` …, `->` →, `<-` ←, `>=` ≥,
 * `<=` ≤, `!=` ≠, `+/-` ±, `(c)` ©, `(r)` ®, `(tm)` ™, and `1/2` ½, `1/4` ¼, `3/4` ¾. Turn a group
 * off with its option: `defineTypography({ quotes: false })`. Guillemets (`<<` «), multiplication
 * (`2x3` 2×3) and superscripts (`^2` ²) are on with theirs: `defineTypography({ guillemets: true })`.
 * Never in inline code or a code block, nor while an IME composes. Backspace right after a
 * conversion takes it back, as it does any input rule (`defineInputRule`).
 */
export function defineTypography(options: TypographyOptions = {}) {
  const on = groups.filter(([group, byDefault]) => options[group] ?? byDefault).flatMap(([, , group]) => group);
  // Dashes first: the character that ends a `--` is the dash's, even a quote.
  if (options.dashes !== false) on.unshift(dashes(options.quotes !== false));
  return defineInputRule(on);
}
