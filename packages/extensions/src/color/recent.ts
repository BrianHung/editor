import type { Command } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { setBackground, setColor } from "./commands";
import type { ColorKind } from "./resolve";

/** A color picked for text or for a background; null is the default. */
export interface PickedColor {
  kind: ColorKind;
  color: string | null;
}

const recentKey = new PluginKey<readonly PickedColor[]>("recentColors");

/** The colors picked in this editor, latest first, each once, five at most. */
export const recentColors = new Plugin<readonly PickedColor[]>({
  key: recentKey,
  state: {
    init: () => [],
    apply(tr, recent) {
      const picked: PickedColor | undefined = tr.getMeta(recentKey);
      if (!picked) return recent;
      return [picked, ...recent.filter((p) => p.kind !== picked.kind || p.color !== picked.color)].slice(0, 5);
    },
  },
});

/** The colors `rememberColor` noted, latest first. */
export const recentColorsOf = (state: EditorState): readonly PickedColor[] => recentKey.getState(state) ?? [];

/** Note a color picked from a menu, for its "Last used" and for `applyLastColor`. */
export const rememberColor =
  (picked: PickedColor): Command =>
  (state, dispatch) => {
    dispatch?.(skipHistory(state.tr.setMeta(recentKey, picked)));
    return true;
  };

/** Color the selection with the color picked last; fails before any pick, so ⌘⇧H's own background applies. */
export const applyLastColor: Command = (state, dispatch) => {
  const last = recentColorsOf(state)[0];
  return !!last && (last.kind === "color" ? setColor : setBackground)(last.color)(state, dispatch);
};
