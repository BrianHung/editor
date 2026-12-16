import { type ComponentPropsWithRef, createElement, type JSX, type ReactElement, type RefCallback } from "react";
import { type SetRef, useMergedRef } from "./merged-ref";

/** The element a part draws: `"button"`, `"div"`. */
export type PartTag = keyof JSX.IntrinsicElements;

/**
 * What a part draws in place of its own element, as Base UI's `render`: an element of yours, which
 * gets the part's props merged with its own (class names joined, styles merged, its handlers run
 * before the part's, and its ref given the element as well as the part's), or a function that gets
 * the part's props and returns the element.
 */
export type RenderProp<T extends PartTag = PartTag> = ReactElement | ((props: ComponentPropsWithRef<T>) => ReactElement);

/**
 * A part's props: its element's, its `ref` (every part forwards one to the element it draws, as Base
 * UI's do), and `render` to draw another element in its place.
 */
export type PartProps<T extends PartTag> = ComponentPropsWithRef<T> & {
  /** What to draw in place of the part's element, as Base UI's `render`: see `RenderProp`. */
  render?: RenderProp<T> | undefined;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** A prop read off an element as the ref it is, or none. */
const refOf = (value: unknown): SetRef<unknown> => (isRef(value) ? value : null);
const isRef = (value: unknown): value is RefCallback<unknown> | { current: unknown } => typeof value === "function" || (isRecord(value) && "current" in value);

/**
 * An element's props with its ref: React 19 keeps the ref in `props`, React 18 beside them, as a
 * plain value. Both are read as descriptors, so neither version's warning getter is called: React 19's
 * on the element, React 18's on `props` in development.
 */
function propsOf(element: ReactElement): Record<string, unknown> {
  const props = isRecord(element.props) ? element.props : {};
  if (Object.getOwnPropertyDescriptor(props, "ref")?.value != null) return props;
  const ref = Object.getOwnPropertyDescriptor(element, "ref")?.value;
  return ref == null ? props : { ...props, ref };
}

/** The part's props under the element's own: class names joined, styles merged, both handlers and both refs kept. */
function mergeProps(part: Record<string, unknown>, own: Record<string, unknown>, ref: RefCallback<unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...part };
  for (const [key, theirs] of Object.entries(own)) {
    // As in React and Base UI, a prop given as `undefined` is not given: the part's stays.
    if (theirs === undefined) continue;
    const mine = part[key];
    merged[key] = theirs;
    if (mine === undefined) continue;
    if (key === "className" && typeof mine === "string" && typeof theirs === "string") merged[key] = `${mine} ${theirs}`;
    else if (key === "style" && isRecord(mine) && isRecord(theirs)) merged[key] = { ...mine, ...theirs };
    else if (key === "ref") merged[key] = ref;
    else if (/^on[A-Z]/.test(key) && typeof mine === "function" && typeof theirs === "function")
      merged[key] = (...args: unknown[]) => {
        theirs(...args);
        mine(...args);
      };
  }
  return merged;
}

/**
 * `render`'s function form, called with the part's props: they are its element's, what `children`
 * was made with, but `ReactElement` doesn't carry their type, so `Part` takes the function with any.
 */
const callRender = (render: (props: never) => ReactElement, props: Record<string, unknown>) =>
  (render as (props: Record<string, unknown>) => ReactElement)(props);

/**
 * Draws a part: `children`, the part's own element, or what `render` draws in its place with the
 * same props (see `RenderProp`). Every headless part draws through it, so each takes `render` the
 * same way: `<Part render={render}><button data-slot="…" {...props} ref={ref} /></Part>`.
 */
export function Part({ render, children }: { render?: ReactElement | ((props: never) => ReactElement) | undefined; children: ReactElement }): ReactElement {
  const props = propsOf(children);
  const own = render && typeof render !== "function" ? propsOf(render) : null;
  const ref = useMergedRef(refOf(own?.ref), refOf(props.ref));
  if (!render) return children;
  if (typeof render === "function") return callRender(render, props);
  return createElement(render.type, mergeProps(props, own ?? {}, ref));
}
