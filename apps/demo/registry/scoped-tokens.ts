"use client";

import { menuScopedTokens } from "@editor-components/react/tokens";
import { type CSSProperties, useMemo } from "react";

// The chains are inline styles rather than generated CSS because a part's scope is any name a host
// gives it (`data-menu="my-picker"` reads --editor-my-picker-menu-*): a stylesheet would need every
// name ahead of time, and CSS can't build a custom property's name from an attribute.

/**
 * Lets a part set tokens for itself: inside it, --editor-<scope>-<token> stands in for --editor-<token>,
 * the first scope first, then the value around the part. A property can't fall back to itself, so the
 * part's parent keeps the value around it as --editor-outer-<token>: spread `outer` on the parent and
 * `inner` on the part. `around` gives a token the part takes when nothing around it sets one.
 */
export function scopedTokens(scopes: readonly (string | undefined)[], tokens: readonly string[], around: Record<string, string> = {}) {
  const outer: CSSProperties & Record<`--${string}`, string> = {};
  const inner: CSSProperties & Record<`--${string}`, string> = {};
  for (const token of tokens) {
    outer[`--editor-outer-${token}`] = `var(--editor-${token})`;
    const value = around[token] ? `var(--editor-outer-${token}, ${around[token]})` : `var(--editor-outer-${token})`;
    inner[`--editor-${token}`] = scopes.reduceRight<string>((rest, scope) => (scope ? `var(--editor-${scope}-${token}, ${rest})` : rest), value);
  }
  return { outer, inner };
}

/** A menu's own tokens, for its name and kind: `scopedTokens` over the manifest's `menuScopedTokens`, kept while they stay the same. */
export function useMenuScope(...scopes: (string | undefined)[]) {
  const key = scopes.join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scopes are the key.
  return useMemo(() => scopedTokens(scopes, menuScopedTokens), [key]);
}
