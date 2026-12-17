import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { setBackground, setColor, toggleBackground } from "./commands";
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
    dispatch?.(state.tr.setMeta(recentKey, picked).setMeta("addToHistory", false));
    return true;
  };

/** Color the selection with the color picked last; before any pick, toggle the background `highlight`. */
export const applyLastColor =
  (highlight = "yellow"): Command =>
  (state, dispatch) => {
    const last = recentColorsOf(state)[0];
    if (!last) return toggleBackground(highlight)(state, dispatch);
    return (last.kind === "color" ? setColor : setBackground)(last.color)(state, dispatch);
  };
