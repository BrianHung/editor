import { type EditorState, PluginKey } from "prosemirror-state";

/** The locale `defineMentionViews({ locale })` writes dates in, kept in the editor's state. */
export const localeKey = new PluginKey<Intl.LocalesArgument>("mention-locale");

/** The locale date mentions are written in, or undefined for the browser's. */
export const mentionLocaleOf = (state: EditorState): Intl.LocalesArgument => localeKey.getState(state);
