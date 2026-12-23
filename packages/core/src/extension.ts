import type { AttributeSpec, MarkSpec, Node, NodeSpec, NodeType } from "prosemirror-model";
import type { EditorState, Plugin, Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import { editorError } from "./diagnostic";
import { contentsOf, type Extension, Facet, locate, makeExtension, treeOf } from "./facet";
import { StateEffect } from "./transaction";

// The built-in facets, whose inputs make the schema, the plugins, the keymaps and the node views.

/**
 * ProseMirror plugins, highest precedence first: `plugin.of(myPlugin)`. Each editor's own, made from
 * its schema or from other facets, is computed: `plugin.compute([], ({ schema }) => new Plugin(…))`.
 */
export const plugin = Facet.define<Plugin | readonly Plugin[]>({ name: "plugin" });

/** Node views by node name, as ProseMirror's `nodeViews` prop. A node's highest view or component draws it. */
export const nodeViews = Facet.define<Readonly<Record<string, NodeViewConstructor>>>({ name: "nodeViews", static: true });

/**
 * @internal What a transaction of the editor's own is recorded as, highest precedence first: `tr`
 * itself, or another transaction from the same state, made without changing `tr` (the suggest mode
 * records an edit as suggestions). Run where corrections are, before them, and the mode's guard
 * judges a transaction as its rewrite: so `state.apply` ends where a view's dispatch does.
 */
export const rewrite = Facet.define<(tr: Transaction, state: EditorState) => Transaction>({ name: "rewrite" });

/**
 * Corrections that keep an invariant inside the transaction that would break it: each adds to `tr`
 * the steps that restore it. A view's dispatch runs them on each of the editor's own transactions
 * before it applies, so the fix is part of the edit and undoes with it; `state.apply` runs them on
 * a copy and appends the steps they add, in the same undo event. A correction that only an edit
 * needs checks `tr.docChanged`. Never on another peer's edit (`isRemoteTransaction`), which its own
 * peer corrected, nor on an undo or redo, which goes back to a document already corrected.
 */
export const correction = Facet.define<(tr: Transaction, state: EditorState) => void>({ name: "correction" });

/** @internal Marks, by name, that every node holding blocks allows as node marks. */
export const blockMark = Facet.define<readonly string[], readonly string[]>({
  combine: (lists) => [...new Set(lists.flat())],
  name: "blockMark",
  static: true,
});

/** An attribute added to node types another extension defines, with how it reads from and writes to the DOM. */
export interface NodeAttrSpec extends AttributeSpec {
  /** The node types it goes on: a name, `"*"` for the `block` group, or a test of each type. */
  type: string | ((type: NodeType) => boolean);
  /** The attribute's name. */
  attr: string;
  /** The DOM attribute it is written as, or a function returning attributes to merge. */
  toDOM?: string | ((value: unknown) => Record<string, string> | null | undefined) | undefined;
  /** Read it back from a parsed element. Defaults to the `toDOM` attribute when that is a string. */
  parseDOM?: ((dom: HTMLElement) => unknown) | undefined;
}

/** Attributes added to existing node types. */
export const nodeAttr = Facet.define<NodeAttrSpec>({ name: "nodeAttr", static: true });

/**
 * A facet's `combine` for records keyed by name: one record of them all, in precedence order. A name
 * given twice with two different values is a conflict, which throws a `RangeError`.
 */
const byName =
  <T>(facet: string) =>
  (records: readonly Readonly<Record<string, T>>[]): Readonly<Record<string, T>> => {
    const out: Record<string, T> = {};
    for (const record of records)
      for (const [name, value] of Object.entries(record)) {
        if (Object.hasOwn(out, name) && out[name] !== value)
          throw editorError("core/duplicate-name", `Two different values for "${name}" in ${facet}: give each name once.`, { kind: RangeError });
        out[name] = value;
      }
    return out;
  };

/**
 * Node specs by name: `nodeSpecs.of({ heading: spec })`, in the schema's order. A name given at a
 * higher precedence replaces the one at a lower (`Prec.high(nodeSpecs.of({ doc }))`); two different
 * specs for one name at one precedence throw a `RangeError`.
 */
export const nodeSpecs = Facet.define<Readonly<Record<string, NodeSpec>>, Readonly<Record<string, NodeSpec>>>({
  name: "nodeSpecs",
  combine: byName("nodeSpecs"),
  static: true,
});
/** Mark specs by name: `markSpecs.of({ strong: spec })`. Names replace and conflict as `nodeSpecs`' do. */
export const markSpecs = Facet.define<Readonly<Record<string, MarkSpec>>, Readonly<Record<string, MarkSpec>>>({
  name: "markSpecs",
  combine: byName("markSpecs"),
  static: true,
});

/** The component types a UI framework's package declares, by declaration merging. */
// biome-ignore lint/suspicious/noEmptyInterface: a framework's package fills it in, by declaration merging.
export interface ComponentTypes {}
/** What draws a node, as the framework declares it in `ComponentTypes`. */
export type NodeComponent = ComponentTypes extends { node: infer C } ? C : unknown;
/** What draws a mark, as the framework declares it in `ComponentTypes`. */
export type MarkComponent = ComponentTypes extends { mark: infer C } ? C : unknown;

/** A UI framework's components that draw nodes, by node name: `nodeComponents.of({ image: ImageView })`. Ranked with `nodeViews`; names replace and conflict as `nodeSpecs`' do. */
export const nodeComponents: Facet<Readonly<Record<string, NodeComponent>>, Readonly<Record<string, NodeComponent>>> = Facet.define({
  name: "nodeComponents",
  combine: byName("nodeComponents"),
  static: true,
});
/** A UI framework's components that draw marks, by mark name: `markComponents.of({ link: LinkView })`. */
export const markComponents: Facet<Readonly<Record<string, MarkComponent>>, Readonly<Record<string, MarkComponent>>> = Facet.define({
  name: "markComponents",
  combine: byName("markComponents"),
  static: true,
});

/** A compartment given other contents by a transaction: `compartment.reconfigure`. */
export const reconfigured = StateEffect.define<{ compartment: Compartment; extension: Extension }>({ name: "reconfigured" });

/** A part of the configuration that can change while the editor runs: `of`, `reconfigure`, `get`. */
export class Compartment {
  private constructor(
    /** @internal */
    readonly name: string,
  ) {}

  /** Define a compartment, named for debugging. */
  static define(name: string): Compartment {
    return new Compartment(name);
  }

  /** The compartment in an extension tree, holding `extension` until it is reconfigured. */
  of(extension: Extension): Extension {
    return makeExtension({ parts: null, children: [extension], level: undefined, compartment: this });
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
      const node = treeOf(ext);
      if (node.compartment === this) return void (found = node.children?.[0]);
      // Into what a compartment holds now, as `flatten` does, so one swapped in is found.
      const held = node.compartment && contents.get(node.compartment);
      for (const child of held ? [held] : (node.children ?? [])) walk(child);
    };
    walk(built.root);
    return found;
  }

  /**
   * An effect that makes the compartment hold `extension`:
   * add it to any transaction (`StateEffect.add(tr, compartment.reconfigure(extension))`). Facet values
   * change as the transaction applies. Plugins, keys, rules and views change once the view's dispatch
   * settles the state (`dispatchTransaction`, `Editor.Root`; a view whose state you keep calls
   * `settle` from `@editor-components/core/binding`). Nodes and marks can't change: the schema is
   * fixed when the state is made. In a state without the compartment, the effect does nothing.
   */
  reconfigure(extension: Extension): StateEffect<unknown> {
    return reconfigured.of({ compartment: this, extension });
  }
}

/** Content: a ProseMirror node, its JSON, or HTML, as `createState` and `setContent` take it. */
export type Content = Node | Record<string, unknown> | string;
