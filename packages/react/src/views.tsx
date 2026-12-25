import { type AttributesFor, type Extension, markAttributes, nodeAttributes, plugin, union } from "@editor-components/core";
import { attributedMarkSpec, attributedNodeSpec, componentsOf, hasMarkComponents, nodePartsOf } from "@editor-components/core/binding";
import { type MarkViewComponentProps, type NodeViewComponentProps, reactKeys, useMergedDOMRefs } from "@handlewithcare/react-prosemirror";
import type { DOMOutputSpec, Mark } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { type ComponentType, type CSSProperties, createElement, forwardRef, type ReactNode, type Ref, useMemo } from "react";
import { nodeViewsOf } from "./components";
import { styleObject } from "./attributes";
import { useEditorState } from "./hooks";

/** What react-prosemirror's `<ProseMirror>` draws the editor's nodes and marks with. */
export interface ViewComponents {
  nodeViewComponents: Record<string, ComponentType<NodeViewComponentProps>>;
  markViewComponents: Record<string, ComponentType<MarkViewComponentProps>>;
}

const keys = plugin.of(reactKeys());

/**
 * What the state of a react-prosemirror `<ProseMirror>` of the app's own needs: react-prosemirror's
 * `reactKeys()`, and marks and nodes' parts drawn by components, which add `markAttributes` and the parts' `nodeAttributes`. Give the view
 * `viewComponentsOf(state)` and `useEditorDispatch(setState)`.
 */
export function ownedView(): Extension {
  return union(keys, drawsComponents);
}

/**
 * Every `<ProseMirror>` this package draws, and an owned one, draws marks with `viewComponentsOf`'s
 * components, never the view's own mark views, which react-prosemirror doesn't draw. Nodes with
 * parts (`nodeParts`) are always drawn by its components.
 */
export const drawsComponents: Extension = hasMarkComponents.of(true);

/**
 * The components `<ProseMirror>` draws `state`'s nodes and marks with: the editor's `nodeComponents`
 * and `markComponents`; for a node with parts (`nodeParts`) and no component of its own, its
 * `toDOM` with its parts' `nodeAttributes`; and for a mark with `markAttributes` and no component of
 * its own, its `toDOM` with them added. The same records while those are, so react-prosemirror keeps its views.
 */
export function viewComponentsOf(state: EditorState): ViewComponents {
  const { nodes, marks } = componentsOf(state);
  const nodeViewComponents = cached(nodeViews, nodes, nodePartsOf(state), (parts) => {
    const drawn = Object.entries(parts).filter(([name]) => !(name in nodes));
    return drawn.length ? { ...Object.fromEntries(drawn.map(([name, list]) => [name, partsNode(list)])), ...nodeViewsOf(nodes) } : nodeViewsOf(nodes);
  });
  const markViewComponents = cached(markViews, marks, markAttributes.get(state), (attributes) => {
    const given = Object.entries(attributes).filter(([name]) => !(name in marks));
    return given.length ? { ...Object.fromEntries(given.map(([name, list]) => [name, attributedMark(list)])), ...marks } : marks;
  });
  return cached(views, nodeViewComponents, markViewComponents, () => ({ nodeViewComponents, markViewComponents }));
}

type Cache<A extends object, B extends object, T> = WeakMap<A, WeakMap<B, T>>;
const nodeViews: Cache<object, object, ViewComponents["nodeViewComponents"]> = new WeakMap();
const markViews: Cache<object, object, ViewComponents["markViewComponents"]> = new WeakMap();
const views: Cache<object, object, ViewComponents> = new WeakMap();

/** What `make` makes of `a` and `b`, made once for each pair. */
function cached<A extends object, B extends object, T>(cache: Cache<A, B, T>, a: A, b: B, make: (b: B) => T): T {
  let byB = cache.get(a);
  if (!byB) cache.set(a, (byB = new WeakMap()));
  let made = byB.get(b);
  if (made === undefined) byB.set(b, (made = make(b)));
  return made;
}

/** Each list of parts' component, so a node keeps its component while its parts are the same. */
const withParts = new WeakMap<readonly string[], ComponentType<NodeViewComponentProps>>();

/**
 * A node drawn as its `toDOM`, with `parts` given their `nodeAttributes`: react-prosemirror's own
 * drawing of a node, which has no element around it, with the parts' attributes added.
 */
function partsNode(parts: readonly string[]): ComponentType<NodeViewComponentProps> {
  let drawn = withParts.get(parts);
  if (!drawn) {
    // biome-ignore lint/correctness/noComponentHookFactories: made once for each list and kept, so React keeps the node's subtree.
    drawn = forwardRef<HTMLElement, Omit<NodeViewComponentProps, "ref">>(function PartsNode({ nodeProps, children, ...props }, ref) {
      const { node, contentDOMRef } = nodeProps;
      const given = useEditorState((state) => nodeAttributes.get(state));
      const spec = useMemo(() => attributedNodeSpec(node, parts, given), [node, given]);
      const both = useMergedDOMRefs<HTMLElement>(ref, contentDOMRef);
      return drawSpec(spec, true, { ref, contentDOMRef, both }, children, props);
    });
    withParts.set(parts, drawn);
  }
  return drawn;
}

type MarkAttributes = readonly AttributesFor<Mark>[];

/** Each list's component, so a mark keeps its component while its attributes are the same. */
const attributed = new WeakMap<MarkAttributes, ComponentType<MarkViewComponentProps>>();

/** A mark drawn as its `toDOM`, with the attributes `list` gives it. */
function attributedMark(list: MarkAttributes): ComponentType<MarkViewComponentProps> {
  let drawn = attributed.get(list);
  if (!drawn) {
    // biome-ignore lint/correctness/noComponentHookFactories: made once for each list and kept, so React keeps the mark's subtree.
    drawn = forwardRef<HTMLElement, Omit<MarkViewComponentProps, "ref">>(function AttributedMark({ markProps, children }, ref) {
      const { mark, inline, contentDOMRef } = markProps;
      const spec = attributedMarkSpec(mark, inline, list);
      const both = useMergedDOMRefs<HTMLElement>(ref, contentDOMRef);
      return drawSpec(spec, true, { ref, contentDOMRef, both }, children, {});
    });
    attributed.set(list, drawn);
  }
  return drawn;
}

interface SpecRefs {
  ref: Ref<HTMLElement>;
  contentDOMRef: Ref<HTMLElement>;
  /** For an outer element that is also the one holding the content. */
  both: Ref<HTMLElement>;
}

/**
 * `spec` as React elements, as react-prosemirror's own (unexported) `OutputSpec` draws a `toDOM`:
 * the outer element takes `ref` and `given`, the props react-prosemirror
 * gives a node's element (its decorations' attributes, `ProseMirror-selectednode`), and the one
 * holding the content `children`.
 */
function drawSpec(spec: DOMOutputSpec, outer: boolean, refs: SpecRefs, children: ReactNode, given: Readonly<Record<string, unknown>>): ReactNode {
  if (typeof spec === "string") return spec;
  // A DOM node, which React can't adopt: the content in a span.
  if (!Array.isArray(spec)) return createElement("span", { ref: refs.both }, children);
  const [tag, second, ...rest] = spec;
  const hasAttrs = second != null && typeof second === "object" && !Array.isArray(second) && !("nodeType" in second);
  const content = hasAttrs || second === undefined ? rest : [second, ...rest];
  const holds = content.length === 1 && content[0] === 0;
  const ref = outer ? (holds ? refs.both : refs.ref) : holds ? refs.contentDOMRef : undefined;
  const own = hasAttrs ? reactProps(second) : {};
  const props = { ...(outer ? mergeProps(own, given) : own), ref };
  if (holds) return createElement(String(tag), props, children);
  return createElement(String(tag), props, ...content.map((child) => drawSpec(child, false, refs, children, {})));
}

/** HTML attributes whose React props are named otherwise: those a `toDOM` writes. */
const propNames: Readonly<Record<string, string>> = {
  class: "className",
  for: "htmlFor",
  contenteditable: "contentEditable",
  tabindex: "tabIndex",
  spellcheck: "spellCheck",
  autocapitalize: "autoCapitalize",
  enterkeyhint: "enterKeyHint",
  inputmode: "inputMode",
};

/** HTML attributes as React's props. */
function reactProps(attrs: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (value == null) continue;
    if (name === "style") out.style = styleObject(String(value));
    else out[propNames[name] ?? name] = value;
  }
  // ProseMirror, not React, keeps what is in an uneditable island of the document (a to-do's box).
  if (out.contentEditable != null) out.suppressContentEditableWarning = true;
  return out;
}

/** `own` with `given` added, as react-prosemirror merges a node's props: classes join, styles merge, and `given`'s other props win. */
function mergeProps(own: Record<string, unknown>, given: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out = { ...own, ...given };
  const classes = [own.className, given.className].filter(Boolean).join(" ");
  if (classes) out.className = classes;
  if (isStyle(own.style) && isStyle(given.style)) out.style = { ...own.style, ...given.style };
  return out;
}

const isStyle = (value: unknown): value is CSSProperties => typeof value === "object" && value !== null;
