// What a code block does in a view: its language menu's state and code pasted from VS Code.
import {
  type ChangeSource,
  type Command,
  markSource,
  type Popup,
  type Reader,
  StateEffect,
  isInCode,
  changedMapping,
  mapPosOrNull,
  skipHistory,
  textSlice,
} from "@editor-components/core";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { type CodeLanguage, codeLanguageLabel, normalizeCodeLanguage } from "./languages";
import { codeBlockAttrsOf, isCodeBlock, targetCodeBlock } from "./node";

/** Which code block's language menu is open, by position. */
export const menuKey = new PluginKey<number | null>("code-language-menu");

/** Open the language menu of the code block at a position, or close it (null). */
export const setMenu = StateEffect.define<number | null>({ name: "setMenu", map: mapPosOrNull });

/** The position of the code block whose language menu is open, if any. */
export const codeLanguageMenuOf = (state: EditorState): number | null => menuKey.getState(state) ?? null;

/** Tracks the open language menu, following its block through edits; closes if the block goes. */
export const languageMenuPlugin = () =>
  new Plugin<number | null>({
    key: menuKey,
    state: {
      init: () => null,
      apply(tr, open, _old, state) {
        const set = StateEffect.valuesOf(tr, setMenu).at(-1);
        if (set !== undefined) return set;
        if (open === null) return null;
        const mapped = changedMapping(tr).mapResult(open);
        return mapped.deleted || !isCodeBlock(state.doc.nodeAt(mapped.pos)) ? null : mapped.pos;
      },
    },
  });

/** Open the language menu of the selection's code block. */
export const openCodeLanguageMenu: Command = openMenu();

/** Open the language menu of the code block at `pos`. */
export const openCodeLanguageMenuAt = (pos: number): Command => openMenu(pos);

export function openMenu(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (menuKey.getState(state) === undefined || !block) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, setMenu.of(block.pos))));
    return true;
  };
}

/** Close the language menu. */
export const closeCodeLanguageMenu: Command = (state, dispatch) => {
  if (codeLanguageMenuOf(state) === null) return false;
  dispatch?.(skipHistory(StateEffect.add(state.tr, setMenu.of(null))));
  return true;
};

/** The code block whose language menu is open: where it is, and its language. */
export interface CodeLanguageMenu {
  pos: number;
  language: string;
}

const openLanguageMenu: Reader<CodeLanguageMenu | null> = Object.assign(
  (state: EditorState): CodeLanguageMenu | null => {
    const pos = codeLanguageMenuOf(state);
    const node = pos === null ? null : state.doc.nodeAt(pos);
    return pos === null || !node ? null : { pos, language: codeBlockAttrsOf(node).language };
  },
  { equal: (a: CodeLanguageMenu | null, b: CodeLanguageMenu | null) => a?.pos === b?.pos && a?.language === b?.language },
);

/** The language menu as a popup, under the block's language button. */
export const codeLanguageMenu: Popup<CodeLanguageMenu> = {
  open: openLanguageMenu,
  close: closeCodeLanguageMenu,
  anchor: "[data-slot=code-language]",
  requires: { extension: "codeBlock()", has: (state) => menuKey.getState(state) !== undefined },
};

/**
 * Set the language of the code block at `pos` and close its menu, in one transaction; `source` says
 * why (a combobox's change details). Closes the menu even when the block has the language already.
 */
export const pickCodeLanguageAt =
  (pos: number, language: string, source?: ChangeSource): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    if (dispatch) {
      const normal = normalizeCodeLanguage(language);
      const tr = StateEffect.add(state.tr, setMenu.of(null));
      if (codeBlockAttrsOf(block.node).language !== normal) tr.setNodeAttribute(block.pos, "language", normal);
      dispatch(source ? markSource(tr, source) : tr);
    }
    return true;
  };

/** What a language menu offers: `languages`, with the block's own `language` first if they lack it (pasted, or set by an agent). */
export const offeredCodeLanguages = (languages: readonly CodeLanguage[], language: string): readonly CodeLanguage[] =>
  language && !languages.some((l) => l.id === language) ? [{ id: language, label: codeLanguageLabel(language) }, ...languages] : languages;

/** One key for every copy, so an editor given code blocks twice keeps one paste handler. */
export const pasteKey = new PluginKey("code-block-vscode-paste");

/**
 * Code copied from VS Code pastes as a code block in its language, or with `"lines"`, a paragraph a
 * line with its indent, as a chat box that keeps code as text takes it. VS Code puts the language on
 * the clipboard as `vscode-editor-data`; pasted inside code, it is plain text as usual.
 */
export const vscodePastePlugin = (as: "code" | "lines" = "code") =>
  new Plugin({
    key: pasteKey,
    props: {
      handlePaste(view, event) {
        const data = event.clipboardData;
        const type = view.state.schema.nodes.code_block;
        if (!data || !type || isInCode(view.state.selection.$from)) return false;
        let mode: unknown;
        try {
          mode = JSON.parse(data.getData("vscode-editor-data") || "null")?.mode;
        } catch {
          // Data another app wrote under VS Code's type that isn't JSON: paste it as any other text.
          return false;
        }
        if (typeof mode !== "string") return false;
        // Line endings as ProseMirror keeps them in code.
        const text = data.getData("text/plain").replace(/\r\n?/g, "\n");
        // In a caption, which a code block can't stand beside or split (an image's isolating one), the
        // default paste puts the text in as one line.
        const { $from } = view.state.selection;
        if (!text || $from.parent.type.spec.isolating) return false;
        // A fragment of one line (a name) pasted into text is text: only lines are code.
        if (!text.includes("\n") && $from.parent.isTextblock && $from.parent.content.size > 0) return false;
        if (as === "lines" && view.state.schema.nodes.paragraph) {
          // Marked as ProseMirror marks its own pastes, for what listens for them.
          const tr = view.state.tr.replaceSelection(textSlice(view.state.schema, text)).setMeta("paste", true).setMeta("uiEvent", "paste");
          view.dispatch(tr.scrollIntoView());
          return true;
        }
        // In place of the textblock, or after it where the paste splits it (a list item's first block is its paragraph).
        // Over a selected block or the whole document, there is no textblock to stand in for.
        if ($from.parent.isTextblock) {
          const parent = $from.node(-1);
          const index = $from.index(-1);
          if (!parent.canReplaceWith(index, index + 1, type) && !parent.canReplaceWith(index + 1, index + 1, type)) return false;
        }
        const block = type.create({ language: normalizeCodeLanguage(mode) }, view.state.schema.text(text));
        view.dispatch(view.state.tr.replaceSelectionWith(block).scrollIntoView());
        return true;
      },
    },
  });
