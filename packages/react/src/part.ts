import {
  cloneElement,
  type ComponentPropsWithRef,
  type CSSProperties,
  createElement,
  type ElementType,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
  type SyntheticEvent,
  useMemo,
} from "react";
import { preventable, skipsEditorHandler } from "./keep-focus";

/** A part's state, which its `className`, `style` and `render` are given and its `data-*` attributes say. */
export type PartState = Readonly<Record<string, unknown>>;

/** What `render` draws a part as: an element, which takes the part's props, or a function of them and the state. */
export type RenderProp<State> = ReactElement | ((props: Record<string, unknown>, state: State) => ReactElement);

/**
 * A part's props: its element's, with `className` and `style` that may be functions of the part's
 * state, and `render` to draw it as another element, as Base UI's parts take them. The state is on
 * the element too, as `data-*` attributes: present (`""`) while true, its value for a string or a
 * number, and absent while false, empty or zero.
 */
export type PartProps<E extends ElementType, State extends PartState = PartState> = Omit<ComponentPropsWithRef<E>, "className" | "style" | "children"> & {
  /** Classes for the part, or a function of its state that returns them. */
  className?: string | ((state: State) => string | undefined) | undefined;
  /** A style for the part, or a function of its state that returns one. It goes over the style the part needs to work. */
  style?: CSSProperties | ((state: State) => CSSProperties | undefined) | undefined;
  /** An element to draw the part as, or a function of its props and state that returns one. */
  render?: RenderProp<State> | undefined;
  /** What the part holds. */
  children?: ReactNode | undefined;
};

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** `kebab` on a type: `menuAnchor` is `menu-anchor`. */
type Kebab<Key extends string> = Key extends `${infer C}${infer Rest}` ? `${C extends Lowercase<C> ? C : `-${Lowercase<C>}`}${Kebab<Rest>}` : Key;

/**
 * A part's `data-*` attributes by name, as its `…DataAttributes` lists them: one for each key of its
 * state, named as `stateAttributes` writes it (`menuAnchor` is `data-menu-anchor`), and any others it sets.
 */
export type PartDataAttributes<State extends PartState = PartState> = {
  readonly [Key in keyof State]: Key extends string ? `data-${Kebab<Key>}` : never;
};

/** The attribute every part has, for its `…DataAttributes` to start from. */
export const slotAttribute = {
  /** Names the part, for a stylesheet to select. */
  slot: "data-slot",
} as const;

/**
 * The state as `data-*` attributes, Base UI's way: `""` while a flag is on, a string or number as it
 * is, and nothing for one that is off, empty or zero, so `data-[attachments]` matches only with some.
 */
export function stateAttributes(state: PartState): Record<`data-${string}`, string | undefined> {
  const out: Record<`data-${string}`, string | undefined> = {};
  for (const [key, value] of Object.entries(state))
    out[`data-${kebab(key)}`] = value === true ? "" : (typeof value === "string" || typeof value === "number") && value ? String(value) : undefined;
  return out;
}

const isHandler = (key: string, value: unknown): value is (event: SyntheticEvent) => void => /^on[A-Z]/.test(key) && typeof value === "function";

/**
 * The part's own props with the given ones over them: the given handler first, then the part's
 * unless it called `event.preventEditorHandler()`; classes joined; the given style over the part's;
 * any other given prop in place of the part's.
 */
export function mergePartProps(own: Readonly<Record<string, unknown>>, given: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...own };
  for (const [key, value] of Object.entries(given)) {
    if (value === undefined) continue;
    const mine = own[key];
    if (isHandler(key, value) && isHandler(key, mine))
      out[key] = (event: SyntheticEvent) => {
        value(preventable(event));
        if (!skipsEditorHandler(event)) mine(event);
      };
    else if (key === "className" && typeof mine === "string" && typeof value === "string") out[key] = `${mine} ${value}`;
    else if (key === "style" && typeof mine === "object" && mine !== null && typeof value === "object" && value !== null) out[key] = { ...mine, ...value };
    else out[key] = value;
  }
  return out;
}

/** One ref from several, each set to the element. */
export function mergeRefs<T>(...refs: readonly (Ref<T> | undefined)[]): RefCallback<T> {
  return (value) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(value);
      else if (ref) Reflect.set(ref, "current", value);
    }
  };
}

/** What `usePart` draws, as Base UI's `useRender` takes it. */
export interface UsePartParameters<State extends PartState, E extends Element> {
  /** The app's `render`, if any. */
  render?: RenderProp<State> | undefined;
  /** The part's ref, or several to set together. */
  ref?: Ref<E> | readonly (Ref<E> | undefined)[] | undefined;
  /** The part's state: what `className`, `style` and `render` are given, and its `data-*` attributes. None by default. */
  state?: State | undefined;
  /** The tag drawn without `render`. Default `div`. */
  defaultTagName?: keyof React.JSX.IntrinsicElements | undefined;
  /** False draws nothing. */
  enabled?: boolean | undefined;
  /** The element's props: the part's own and the app's, whose `className` and `style` may be functions of the state. */
  props?: Readonly<Record<string, unknown>> | undefined;
  /**
   * What the part has under the app's props: the style it needs to work, and the attributes the
   * editor's `nodeAttributes` give it (`useNodeAttributes`). Classes join the app's; its style goes under the app's.
   */
  base?: Readonly<{ className?: string | undefined; style?: CSSProperties | undefined } & Record<string, unknown>> | undefined;
}

const noProps: Readonly<Record<string, unknown>> = {};

const isStateFunction = (value: unknown): value is (state: PartState) => unknown => typeof value === "function";
const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const isRefList = <E>(ref: Ref<E> | readonly (Ref<E> | undefined)[] | undefined): ref is readonly (Ref<E> | undefined)[] => Array.isArray(ref);

/**
 * Draws a part as `defaultTagName`, or as its `render`: `className` and `style` resolved against
 * its state, and the state written as `data-*` attributes, as Base UI's `useRender` does.
 */
export function usePart<State extends PartState, E extends Element = HTMLElement>(
  parameters: UsePartParameters<State, E> & { state: State },
): ReactElement | null;
export function usePart<E extends Element = HTMLElement>(parameters: UsePartParameters<PartState, E>): ReactElement | null;
export function usePart<E extends Element>({
  render,
  ref,
  state = noProps,
  defaultTagName = "div",
  enabled = true,
  props = noProps,
  base = noProps,
}: UsePartParameters<PartState, E>): ReactElement | null {
  const refs = isRefList(ref) ? ref : [ref];
  // biome-ignore lint/correctness/useExhaustiveDependencies: the refs themselves, however many are passed.
  const merged = useMemo(() => (refs.length === 1 ? refs[0] : mergeRefs(...refs)), refs);
  if (!enabled) return null;
  const { className, style, ...rest } = props;
  const { className: baseClass, style: baseStyle, ...baseRest } = base;
  const given = isStateFunction(className) ? className(state) : className;
  const givenStyle = isStateFunction(style) ? style(state) : style;
  const drawn: Record<string, unknown> = {
    ...stateAttributes(state),
    ...baseRest,
    ...rest,
    ref: merged,
    className: [baseClass, given].filter(Boolean).join(" ") || undefined,
    style: baseStyle || givenStyle ? { ...(isObject(baseStyle) ? baseStyle : {}), ...(isObject(givenStyle) ? givenStyle : {}) } : undefined,
  };
  if (!render) return createElement(defaultTagName, drawn);
  if (typeof render === "function") return render(drawn, state);
  return cloneElement(render, mergePartProps(drawn, isValidElement<Record<string, unknown>>(render) ? render.props : {}));
}
