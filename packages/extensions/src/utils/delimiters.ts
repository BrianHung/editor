import type { MarkType } from "prosemirror-model";
import type { InputRule } from "prosemirror-inputrules";
import { markRule } from "./rules";

const escapeRegExp = (text: string) => text.replace(/[\\^$.*+?()[\]{}|-]/g, "\\$&");

/**
 * The rule for text between two `marker`s as you type: `**bold**`, `_italic_`, `~strike~`. A
 * one-character marker isn't one after a word or another of itself, so `snake_case` and the inner
 * `*` of `**` stay text.
 */
export function delimiterRule(marker: string, type: MarkType): InputRule {
  const m = escapeRegExp(marker);
  const c = escapeRegExp(marker[0] ?? "");
  const before = marker.length === 1 ? `(?<![${c}\\w])` : "";
  return markRule(new RegExp(`${before}${m}([^${c}\\s](?:[^${c}]*[^${c}\\s])?)${m}$`), type);
}

/** Each marker's rule, the longest first, so `**` is tried before `*`. */
export const delimiterRules = (markers: readonly string[], type: MarkType): InputRule[] =>
  [...markers].sort((a, b) => b.length - a.length).map((marker) => delimiterRule(marker, type));
