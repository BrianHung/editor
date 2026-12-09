import { definePlugin, union } from "@editor-components/core";
import { defineNodeComponents } from "@editor-components/react";
import { Plugin } from "prosemirror-state";
import { localeKey } from "./locale";
import { MentionView } from "./view";

export { type UseDatePicker, type UseDatePickerOptions, useDatePicker } from "./use-date-picker";
export { useToday } from "./use-today";
export { MentionView } from "./view";

/** Options for `defineMentionViews`. */
export interface MentionViewsOptions {
  /** The locale date mentions are written in, as `Intl` takes it. Default: the browser's. */
  locale?: Intl.LocalesArgument;
}

/** Mentions drawn by `MentionView`. Add with `defineMentions()`. */
export function defineMentionViews({ locale }: MentionViewsOptions = {}) {
  return union(
    defineNodeComponents({ mention: MentionView }),
    definePlugin(new Plugin<Intl.LocalesArgument>({ key: localeKey, state: { init: () => locale, apply: (_tr, value) => value } })),
  );
}
