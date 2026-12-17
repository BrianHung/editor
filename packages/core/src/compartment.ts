import type { Command, EditorState } from "prosemirror-state";
import { editorError } from "./diagnostic";
import { contentsOf, type Extension, type MarksOf, makeExtension, type NodesOf, nodeOf, locate } from "./facet";
import { addSwap, resolveExtension, swappedValues } from "./resolve";

let compartmentCount = 0;

/** A part of the configuration that can be swapped while the editor runs. It holds plugins, keys, rules and facet values, not nodes or marks. */
export class Compartment {
  private constructor(
    /** @internal */
    readonly name: string,
  ) {}

  /** Define a compartment, named for debugging. */
  static define(name = `compartment${++compartmentCount}`): Compartment {
    return Compartment.define(name);
  }

  /** The compartment in an extension tree, holding `extension` until it is reconfigured. */
  of<E extends Extension>(extension: E): Extension<NodesOf<E>, MarksOf<E>> {
    return makeExtension({ parts: null, children: [extension], priority: undefined, compartment: this });
  }

  /** What the compartment holds in `state`, or undefined when it isn't in it. */
  get(state: EditorState): Extension | undefined {
    const built = locate(state);
    if (!built) return undefined;
    const contents = contentsOf(state);
    if (contents.has(this)) return contents.get(this);
    let found: Extension | undefined;
    const walk = (ext: Extension) => {
      if (found) return;
      const node = nodeOf(ext);
      if (node.compartment === this) return void (found = node.children?.[0]);
      // Into what a compartment holds now, as `flatten` does, so one swapped in is found.
      const held = node.compartment && contents.get(node.compartment);
      for (const child of held ? [held] : (node.children ?? [])) walk(child);
    };
    walk(built.root);
    return found;
  }

  /** `state` with the compartment holding `extension`, plugins in both keeping their state. */
  reconfigure(state: EditorState, extension: Extension): EditorState {
    const built = locate(state);
    if (!built)
      throw editorError(
        "core/cant-reconfigure",
        `"${this.name}" can't be reconfigured: this state wasn't made from an extension (createState or resolveExtension).`,
      );
    const contents = new Map(contentsOf(state)).set(this, extension);
    const { plugins } = resolveExtension(built.root, { schema: state.schema, compartments: contents, state });
    const outside = state.plugins.filter((p) => !built.plugins.includes(p));
    return state.reconfigure({ plugins: [...plugins, ...outside] });
  }

  /**
   * A command that swaps what the compartment holds in a transaction, for code that can dispatch but
   * doesn't own the state. Only facet values may change this way; it throws when plugins, keys, rules
   * or nodes would.
   */
  swap(extension: Extension): Command {
    return (state, dispatch) => {
      const built = locate(state);
      const held = this.get(state);
      if (!built || held === undefined || held === extension) return false;
      if (!swappedValues(built, new Map(contentsOf(state)).set(this, extension)))
        throw editorError(
          "core/cant-swap",
          `"${this.name}" can't be swapped in a transaction: it would change plugins, keys, rules, nodes or views. Reconfigure the state: compartment.reconfigure(state, extension).`,
        );
      dispatch?.(addSwap(state.tr, this, extension));
      return true;
    };
  }
}

/** `Compartment.define(name)`. */
export const defineCompartment = (name?: string): Compartment => Compartment.define(name);
