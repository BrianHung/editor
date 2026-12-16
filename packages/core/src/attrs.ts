import type { Attrs, AttributeSpec } from "prosemirror-model";

// Node and mark attributes typed from their specs. ProseMirror's `Attrs` is `{ [k: string]: any }`,
// so each read of `node.attrs.x` was untyped; a reader made from the spec says what each holds.

/** A type ProseMirror's `validate` string names. */
type Named<T extends string> = T extends "string"
  ? string
  : T extends "number"
    ? number
    : T extends "boolean"
      ? boolean
      : T extends "null"
        ? null
        : T extends "undefined"
          ? undefined
          : T extends "object"
            ? object
            : unknown;

/** The types a `validate` string names, `"string|null"` being `string | null`. */
type Validated<V extends string> = V extends `${infer T}|${infer Rest}` ? Named<T> | Validated<Rest> : Named<V>;

/** A literal default's type, widened: `""` is a string. A `null` default says nothing of the values to come. */
type Widened<D> = D extends string ? string : D extends number ? number : D extends boolean ? boolean : D extends null ? unknown : D;

/**
 * One attribute's type, from the check ProseMirror makes of its value: what a `validate` string
 * names, or what a `validate` assertion function asserts (`(value: unknown) => asserts value is
 * MediaWidth`); else its default's type, else `unknown`.
 */
export type AttrType<S> = S extends { readonly validate: (value: unknown) => asserts value is infer T }
  ? T
  : S extends { readonly validate: infer V extends string }
    ? string extends V
      ? unknown
      : Validated<V>
    : S extends { readonly default: infer D }
      ? Widened<D>
      : unknown;

/** Attribute specs, typed: `AttrsOf<typeof headingAttrs>` is `{ level: number }`. */
export type AttrsOf<A> = { readonly [K in keyof A]: AttrType<A[K]> };

/**
 * The reader of the attributes a node or mark type has, typed from the specs it is made with, for
 * code that knows which type it holds:
 *
 * ```ts
 * const headingAttrs = { level: { default: 1, validate: "number" } } as const satisfies Record<string, AttributeSpec>;
 * export const headingAttrsOf = attrsReader(headingAttrs); // headingAttrsOf(node).level: number
 * ```
 *
 * Write the specs `as const`, so each `validate` string keeps its literal. The reader takes the
 * specs at their word, as ProseMirror's `node.check()` does, and costs nothing: it returns
 * `node.attrs` as it is.
 */
export function attrsReader<const A extends Readonly<Record<string, AttributeSpec>>>(_attrs: A): (of: { readonly attrs: Attrs }) => AttrsOf<A> {
  return typedAttrs;
}

/** `attrs`, typed as its specs say. */
const typedAttrs = <A>(of: { readonly attrs: Attrs }): A => of.attrs as A;
