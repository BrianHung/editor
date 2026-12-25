import { type AttributesFor, type Extension, markAttributes, plugin, union } from "@editor-components/core";
import { attributedMarkSpec, hasMarkComponents, componentsOf } from "@editor-components/core/binding";
import { type MarkViewComponentProps, type NodeViewComponentProps, reactKeys, useMergedDOMRefs } from "@handlewithcare/react-prosemirror";
import type { DOMOutputSpec, Mark } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { type ComponentType, type CSSProperties, createElement, forwardRef, type ReactNode, type Ref } from "react";
import { nodeViewsOf } from "./components";

/** What react-prosemirror's `<ProseMirror>` draws the editor's nodes and marks with. */
export interface ViewComponents {
  nodeViewComponents: Record<string, ComponentType<NodeViewComponentProps>>;
  markViewComponents: Record<string, ComponentType<MarkViewComponentProps>>;
}

const keys = plugin.of(reactKeys());

/**
 * What the state of a react-prosemirror `<ProseMirror>` of the app's own needs: react-prosemirror's
 * `reactKeys()`, and marks drawn by components, which add `markAttributes`. Give the view
 * `viewComponentsOf(state)` and `useEditorDispatch(setState)`.
 */
export function ownedView(): Extension {
  return union(keys, drawsMarks);
}

/** Every `<ProseMirror>` this package draws, and an owned one, draws marks with `viewComponentsOf`'s components, never the view's mark views. */
export const drawsMarks: Extension = hasMarkComponents.of(true);

const drawn = new WeakMap<object, WeakMap<object, ViewComponents>>();

/**
 * The components `<ProseMirror>` draws `state`'s nodes and marks with: the editor's `nodeComponents`
 * and `markComponents`, and for a mark with `markAttributes` and no component of its own, its
 * `toDOM` with them added. The same records while those are, so react-prosemirror keeps its views.
 */
export function viewComponentsOf(state: EditorState): ViewComponents {
  const components = componentsOf(state);
  const attributes = markAttributes.get(state);
  let byAttributes = drawn.get(components);
  if (!byAttributes) drawn.set(components, (byAttributes = new WeakMap()));
  let views = byAttributes.get(attributes);
  if (!views) {
    const { nodes, marks } = components;
    const given = Object.entries(attributes).filter(([name]) => !(name in marks));
    views = {
      nodeViewComponents: nodeViewsOf(nodes),
      markViewComponents: given.length ? { ...Object.fromEntries(given.map(([name, list]) => [name, attributedMark(list)])), ...marks } : marks,
    };
    byAttributes.set(attributes, views);
  }
  return views;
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
      return drawSpec(spec, true, { ref, contentDOMRef, both }, children);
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

/** `spec` as React elements: the outer element takes `ref`, and the one holding the content `children`. */
function drawSpec(spec: DOMOutputSpec, outer: boolean, refs: SpecRefs, children: ReactNode): ReactNode {
  if (typeof spec === "string") return spec;
  // A DOM node, which React can't adopt: the content in a span.
  if (!Array.isArray(spec)) return createElement("span", { ref: refs.both }, children);
  const [tag, second, ...rest] = spec;
  const hasAttrs = second != null && typeof second === "object" && !Array.isArray(second) && !("nodeType" in second);
  const content = hasAttrs || second === undefined ? rest : [second, ...rest];
  const holds = content.length === 1 && content[0] === 0;
  const ref = outer ? (holds ? refs.both : refs.ref) : holds ? refs.contentDOMRef : undefined;
  const props = { ...(hasAttrs ? reactProps(second) : {}), ref };
  if (holds) return createElement(String(tag), props, children);
  return createElement(String(tag), props, ...content.map((child) => drawSpec(child, false, refs, children)));
}

/** HTML attributes as React's props. */
function reactProps(attrs: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (value == null) continue;
    if (name === "class") out.className = value;
    else if (name === "for") out.htmlFor = value;
    else if (name === "style") out.style = styleObject(String(value));
    else out[name] = value;
  }
  return out;
}

function styleObject(css: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const declaration of css.split(";")) {
    const at = declaration.indexOf(":");
    if (at < 0) continue;
    const property = declaration.slice(0, at).trim();
    const value = declaration.slice(at + 1).trim();
    if (property) out[property.startsWith("--") ? property : property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value;
  }
  return out;
}
