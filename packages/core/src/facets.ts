import type { InputRule } from "prosemirror-inputrules";
import type { MarkSpec, NodeSpec } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";
import type { NodeViewConstructor } from "prosemirror-view";
import type { NodeAttrSpec, NodeAttrTarget } from "./builtins";
import type { ExtensionContext, PluginSource } from "./extension";
import { defineFacet } from "./facet";

/*
 * The built-in facets, exported as `facets`. Everything an editor is made of is an input to one of
 * these: the schema's nodes and marks, plugins, keys, input rules, node views. The `define*`
 * functions are shorthand for their `of`, and a plugin can read any of them with
 * `ctx.facet(facets.keymaps)` while it is made (all the keys bound, say, for a help panel). They are
 * static: the schema and plugins are fixed per configuration.
 */

/** Node types by name. The first (highest) of a name is the one in the schema; `doc` is the top node. */
export const nodes = defineFacet<{ name: string; spec: NodeSpec }>({ static: true, name: "nodes" });
/** Mark types by name. The first (highest) of a name wins. */
export const marks = defineFacet<{ name: string; spec: MarkSpec }>({ static: true, name: "marks" });
/** Attributes added to node types defined elsewhere. */
export const nodeAttrs = defineFacet<{ type: NodeAttrTarget; attr: string; spec: NodeAttrSpec }>({ static: true, name: "nodeAttrs" });
/**
 * Marks, by name, that every node holding blocks (the document, a list item, a quote) allows on the
 * blocks in it, as node marks: a suggestion's insertion and deletion marks on a whole block. Nodes
 * of inline content allow every mark already.
 */
export const blockMarks = defineFacet<readonly string[], readonly string[]>({
  static: true,
  combine: (lists) => [...new Set(lists.flat())],
  name: "blockMarks",
});
/**
 * What a view dispatches in place of a transaction, applied in priority order: the one place a
 * transaction can be replaced rather than refused (ProseMirror's `filterTransaction` only refuses).
 * Recording an edit as a suggestion is one. `filterDispatch(state, tr)` applies them; `Editor.Root`
 * does on every dispatch, and a plain view calls it in its `dispatchTransaction`.
 */
export const dispatchFilters = defineFacet<(tr: Transaction, state: EditorState) => Transaction>({ static: true, name: "dispatchFilters" });
/** ProseMirror plugins, highest priority first. */
export const plugins = defineFacet<PluginSource>({ static: true, name: "plugins" });
/** Keymaps, highest priority first: a key one handles never reaches a lower one. */
export const keymaps = defineFacet<Readonly<Record<string, Command>>>({ static: true, name: "keymaps" });
/** Input rules, gathered into the editor's one input-rules plugin. */
export const inputRules = defineFacet<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
  static: true,
  name: "inputRules",
});
/** Node views by node name. The first (highest) of a name wins. */
export const nodeViews = defineFacet<{ name: string; view: NodeViewConstructor }>({ static: true, name: "nodeViews" });
/** A UI framework's components that draw nodes and marks, handed back by `resolve` for the framework to render. */
export const components = defineFacet<{ target: "node" | "mark"; name: string; component: unknown }>({ static: true, name: "components" });
