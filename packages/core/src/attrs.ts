import type { Attrs, AttributeSpec } from "prosemirror-model";

// ProseMirror types `node.attrs` as `{ [k: string]: any }`. A reader made from the specs reads them
// typed, without a cast at each site.

/** The types `validate` strings name. */
type Named = { string: string; number: number; boolean: boolean; null: null; undefined: undefined; object: object };

/** The types a `validate` string names: `"string|null"` is `string | null`. */
type Validated<V extends string> = V extends `${infer T}|${infer Rest}` ? Validated<T> | Validated<Rest> : V extends keyof Named ? Named[V] : unknown;

/** A literal default, widened: `""` is a string. A `null` default says nothing of later values. */
type Widened<D> = D extends string ? string : D extends number ? number : D extends boolean ? boolean : D extends null ? unknown : D;

/** One attribute's type: what its `validate` assertion or string names, else its default's type. */
type AttrType<S> = S extends { readonly validate: (value: unknown) => asserts value is infer T }
  ? T
  : S extends { readonly validate: infer V extends string }
    ? string extends V
      ? unknown
      : Validated<V>
    : S extends { readonly default: infer D }
      ? Widened<D>
      : unknown;

/** Attributes typed from their specs: `AttrsOf<typeof headingAttrs>` is `{ level: number }`. */
export type AttrsOf<A> = { readonly [K in keyof A]: AttrType<A[K]> };

/** A reader of a node's or mark's attributes, typed from the specs (written `as const`). It returns `attrs` as it is. */
export function attrsReader<const A extends Readonly<Record<string, AttributeSpec>>>(_attrs: A): (of: { readonly attrs: Attrs }) => AttrsOf<A> {
  return typedAttrs;
}

const typedAttrs = <A>(of: { readonly attrs: Attrs }): A => of.attrs as A;
