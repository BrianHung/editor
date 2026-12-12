import type { EditorState } from "prosemirror-state";
import { type CompartmentRef, type Extension, makeExtension, nodeOf } from "./extension";
import { locate } from "./facet";
import { resolve } from "./resolve";

/**
 * A part of the configuration that can be swapped while the editor runs, as CodeMirror's
 * `Compartment`: editable or read-only, a placeholder, collaboration on or off.
 *
 * ```ts
 * const readOnly = defineCompartment();
 * const state = createState(union(page, readOnly.of(editable(true))));
 * view.updateState(readOnly.reconfigure(view.state, editable(false)));
 * ```
 *
 * The schema is fixed when the state is made, so what a compartment holds can change plugins, keys,
 * rules and facet values, not nodes or marks.
 */
export interface Compartment extends CompartmentRef {
  /** The compartment in an extension tree, holding `extension` until it is reconfigured. */
  of<Nodes extends string, Marks extends string>(extension: Extension<Nodes, Marks>): Extension<Nodes, Marks>;
  /**
   * `state` with the compartment holding `extension` instead: ProseMirror's own `state.reconfigure`
   * with the plugins the new configuration makes. Plugins in both keep their state. Plugins added to
   * the state outside its extension (by a framework) stay, after the rest.
   */
  reconfigure(state: EditorState, extension: Extension): EditorState;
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
      if (built.contents.has(compartment)) return built.contents.get(compartment);
      let found: Extension | undefined;
      const walk = (ext: Extension) => {
        if (found) return;
        const node = nodeOf(ext);
        if (node.compartment === compartment) found = node.children?.[0];
        else for (const child of node.children ?? []) walk(child);
      };
      walk(built.root);
      return found;
    },
    reconfigure(state, extension) {
      const built = locate(state);
      if (!built) throw new Error(`"${name}" can't be reconfigured: this state wasn't made from an extension (createState or resolve).`);
      const contents = new Map(built.contents).set(compartment, extension);
      const { plugins } = resolve(built.root, state.schema, { compartments: contents, state });
      const outside = state.plugins.filter((p) => !built.plugins.includes(p));
      return state.reconfigure({ plugins: [...plugins, ...outside] });
    },
  };
  return compartment;
}
