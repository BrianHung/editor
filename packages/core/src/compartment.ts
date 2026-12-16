import type { Command, EditorState } from "prosemirror-state";
import { type CompartmentRef, type Extension, makeExtension, nodeOf } from "./extension";
import { contentsOf, locate } from "./facet";
import { addSwap, resolveExtension, swappedValues } from "./resolve";
import { editorError } from "./diagnostic";

/**
 * A part of the configuration that can be swapped while the editor runs: CodeMirror's
 * `Compartment`. It can hold plugins, keys, rules and facet values, not nodes or marks.
 */
export interface Compartment extends CompartmentRef {
  /** The compartment in an extension tree, holding `extension` until it is reconfigured. */
  of<Nodes extends string, Marks extends string>(extension: Extension<Nodes, Marks>): Extension<Nodes, Marks>;
  /** `state` with the compartment holding `extension`, plugins in both keeping their state. */
  reconfigure(state: EditorState, extension: Extension): EditorState;
  /**
   * Swap what the compartment holds for `extension` in a transaction, as CodeMirror's
   * `compartment.reconfigure` effect does, for whoever can dispatch but doesn't own the state (a
   * part under `Editor.Provider`). Only facet values change this way: a plugin reads them with
   * `facetValue(state, facet)` as it runs, not from `ctx.facet` as it is made. Throws when the swap
   * would change plugins, keys, rules, nodes or views, which `reconfigure` makes; fails when the
   * compartment isn't in the state or already holds `extension`. Not an edit.
   */
  swap(extension: Extension): Command;
  /** What the compartment holds in `state`, or undefined when it isn't in it. */
  get(state: EditorState): Extension | undefined;
}

let count = 0;

/** A new compartment. */
export function defineCompartment(name = `compartment${++count}`): Compartment {
  const compartment: Compartment = {
    name,
    of: <Nodes extends string, Marks extends string>(extension: Extension<Nodes, Marks>) =>
      makeExtension<Nodes, Marks>({ parts: null, children: [extension], priority: undefined, compartment }),
    get(state) {
      const built = locate(state);
      if (!built) return undefined;
      const contents = contentsOf(state);
      if (contents.has(compartment)) return contents.get(compartment);
      let found: Extension | undefined;
      const walk = (ext: Extension) => {
        if (found) return;
        const node = nodeOf(ext);
        if (node.compartment === compartment) return void (found = node.children?.[0]);
        // Into what a compartment holds now, as `flatten` does, so one swapped in is found.
        const held = node.compartment && contents.get(node.compartment);
        for (const child of held ? [held] : (node.children ?? [])) walk(child);
      };
      walk(built.root);
      return found;
    },
    reconfigure(state, extension) {
      const built = locate(state);
      if (!built)
        throw editorError(
          "core/cant-reconfigure",
          `"${name}" can't be reconfigured: this state wasn't made from an extension (createState or resolveExtension).`,
        );
      const contents = new Map(contentsOf(state)).set(compartment, extension);
      const { plugins } = resolveExtension(built.root, { schema: state.schema, compartments: contents, state });
      const outside = state.plugins.filter((p) => !built.plugins.includes(p));
      return state.reconfigure({ plugins: [...plugins, ...outside] });
    },
    swap: (extension) => (state, dispatch) => {
      const built = locate(state);
      const held = compartment.get(state);
      if (!built || held === undefined || held === extension) return false;
      if (!swappedValues(built, new Map(contentsOf(state)).set(compartment, extension)))
        throw editorError(
          "core/cant-swap",
          `"${name}" can't be swapped in a transaction: it would change plugins, keys, rules, nodes or views. Reconfigure the state: compartment.reconfigure(state, extension).`,
        );
      dispatch?.(addSwap(state.tr, compartment, extension));
      return true;
    },
  };
  return compartment;
}
