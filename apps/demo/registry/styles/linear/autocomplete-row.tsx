// linear's copy of registry/autocomplete-row.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { usePhrase } from "@editor-components/react";
import type { Completion, CompletionOption } from "@editor-components/autocomplete";
import { Autocomplete } from "@editor-components/autocomplete/react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A completion as a menu row shows it: an icon, a shortcut, a badge and a preview, beside `Completion`'s label and detail. */
export interface MenuCompletion extends Completion {
  /** The row's icon, before its label. */
  icon?: ReactNode | undefined;
  /**
   * Keys that do the same, shown at the row's end where a style shows them: one string as it is
   * typed (`#`, `1.`), or a list of keys, each in its own box (`["⌘", "⌥", "1"]`).
   */
  shortcut?: string | readonly string[] | undefined;
  /** A word after the label in a pill: "New", "Beta". */
  badge?: string | undefined;
  /** What picking it does, when not what its label says: "Turn into", after the label and muted in every look. */
  action?: string | undefined;
  /** Shown beside the menu while the row is highlighted, where a style shows previews. */
  preview?: ReactNode | undefined;
  /** Tells the row from another with the same label and detail, as React's key: a block's insert and its Turn into. */
  id?: string | undefined;
}

/** A row's shortcut: one string as typed, or each key in its own `<kbd>`, which a style can box. Hidden from the option's name, which is its label. */
function Shortcut({ keys }: { keys: string | readonly string[] }) {
  return (
    <kbd
      aria-hidden
      dir="ltr"
      data-slot="autocomplete-row-shortcut"
      className="ml-auto flex-none font-sans hidden font-medium text-[length:11px] tracking-[normal] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] gap-0.75 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:gap-1 leading-(--text-xs--line-height)"
    >
      {typeof keys === "string"
        ? keys
        : keys.map((key, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
            <kbd key={i} className="font-[inherit]">
              {key}
            </kbd>
          ))}
    </kbd>
  );
}

/** A completion's label with the part the query matched in `<mark>`s, in the row's own color, bold. */
export function MenuLabel({ className, ...props }: ComponentProps<typeof Autocomplete.Label>) {
  return (
    <Autocomplete.Label
      data-slot="autocomplete-label"
      className={cn("[&_mark]:bg-transparent [&_mark]:font-[inherit] [&_mark]:text-inherit", className)}
      {...props}
    />
  );
}

/** `text` with the first run that matches `query` in a `<mark>`, bold: for text that isn't a completion's label. */
export function Match({
  text,
  query,
  className,
  ...props
}: Omit<ComponentProps<"mark">, "children"> & {
  /** The text to show. */
  text: string;
  /** What was typed: its first match in `text`, ignoring case, is marked. */
  query: string;
}) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark data-slot="autocomplete-row-match" className={cn("bg-transparent font-[inherit] text-inherit", className)} {...props}>
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** "Enter", on the highlighted row only, where a style shows it (hidden by default). */
export function EnterHint({ className, children, ...props }: ComponentProps<"kbd">) {
  const say = usePhrase();
  return (
    <kbd
      aria-hidden
      data-slot="autocomplete-row-enter-hint"
      className={cn(
        "ml-auto hidden flex-none rounded-sm bg-accent px-1 font-sans text-xs text-muted-foreground leading-5 group-data-highlighted/item:hidden",
        className,
      )}
      {...props}
    >
      {children ?? say("Enter")}
    </kbd>
  );
}

/** A word after a row's label in a pill: "New", "Agent". */
export function MenuBadge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="autocomplete-row-badge"
      className={cn("flex-none px-1 py-0.5 font-medium text-primary bg-[color:light-dark(lch(95_0_282),_lch(20.82_1.3_272))] text-[length:11px] rounded-[4px] leading-none", className)}
      {...props}
    />
  );
}

/** A row's icon, label (with the match marked), detail, badge and shortcut, laid out as the option's own (`display: contents`). */
export function MenuRow({
  option,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  /** The option the row shows: its icon, label with the query marked, detail and the Enter hint. */
  option: CompletionOption<MenuCompletion>;
}) {
  const { icon, detail, shortcut, badge, action } = option.completion;
  return (
    <span data-slot="autocomplete-row-content" className={cn("contents", className)} {...props}>
      {icon && (
        <span
          aria-hidden
          className="flex flex-none items-center justify-center group-data-highlighted/item:text-inherit size-5 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-autocomplete-row-menu-row"
        >
          {icon}
        </span>
      )}
      <span className="cn-autocomplete-row-menu-row-description-gap flex min-w-0 flex-1 items-center gap-1">
        <MenuLabel option={option} className="truncate" />
        {action && <span className="flex-none text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-autocomplete-row-menu-row-menu-muted"> · {action}</span>}
        {detail && <span className="flex-none text-[length:inherit] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hidden cn-autocomplete-row-menu-row-detail-size">{detail}</span>}
        {badge && <MenuBadge>{badge}</MenuBadge>}
      </span>
      {shortcut && <Shortcut keys={shortcut} />}
    </span>
  );
}

/**
 * Rows standing in for results a source is still searching for: an icon and a line of text each,
 * of different lengths, in `--muted`.
 */
export function MenuSkeleton({
  rows = [0.55, 0.9, 0.7],
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  /** Each row's text width, as a fraction of the row; three rows by default. */
  rows?: readonly number[] | undefined;
}) {
  return (
    <div data-slot="autocomplete-row-skeleton" aria-hidden className={cn("flex flex-col gap-0", className)} {...props}>
      {rows.map((width, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows don't move.
          key={i}
          className="flex items-center h-[calc(34px+6px)] px-2.5 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:px-2 [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:h-[calc(28px+6px)] gap-2 [&:where(.style-linear_[data-menu=toolbar],_.style-linear_[data-menu=toolbar]_*)]:px-2 cn-autocomplete-row-menu-skeleton"
        >
          <span className="flex flex-none justify-center w-5 cn-autocomplete-row-menu-skeleton-icon-size">
            <span className="cn-autocomplete-row-menu-skeleton-menu-skeleton h-4.5 w-4 rounded-sm bg-muted" />
          </span>
          <span
            className="cn-autocomplete-row-menu-skeleton-2 h-3.5 rounded-sm bg-muted"
            style={{ width: `${width * 100}%`, maxWidth: "calc(100% - 2.5rem)" }}
          />
        </div>
      ))}
    </div>
  );
}
