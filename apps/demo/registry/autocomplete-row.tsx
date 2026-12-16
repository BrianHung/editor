"use client";

import type { Completion, CompletionOption } from "@editor-components/autocomplete";
import { Autocomplete } from "@editor-components/autocomplete/react";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";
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
      data-slot="shortcut"
      className="ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) [font-weight:var(--editor-menu-shortcut-weight)] font-sans text-(length:--editor-menu-shortcut-size) text-[var(--editor-menu-shortcut-color,var(--editor-menu-muted))] tracking-(--editor-menu-shortcut-tracking) [display:var(--editor-menu-shortcut-display)]"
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

/** A completion's label with the part the query matched in `<mark>`s, colored by --editor-menu-match-*. */
export const MenuLabel = forwardRef<ComponentRef<typeof Autocomplete.Label>, ComponentProps<typeof Autocomplete.Label>>(function MenuLabel(
  { className, ...props },
  ref,
) {
  return (
    <Autocomplete.Label
      ref={ref}
      {...props}
      className={cn(
        "[&_mark]:bg-(--editor-menu-match-background) [&_mark]:font-(--editor-menu-match-weight) [&_mark]:text-(--editor-menu-match-color)",
        className,
      )}
    />
  );
});

/** `text` with the first run that matches `query` in a `<mark>`, colored by --editor-menu-match-*: for text that isn't a completion's label. */
export function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark data-slot="match" className="bg-(--editor-menu-match-background) font-(--editor-menu-match-weight) text-(--editor-menu-match-color)">
        {text.slice(at, at + query.length)}
      </mark>
      {text.slice(at + query.length)}
    </>
  );
}

/** "Enter", on the highlighted row only, where a style shows it (--editor-menu-enter-display). */
export function EnterHint() {
  return (
    <kbd
      aria-hidden
      className="ml-auto hidden flex-none rounded-[4px] bg-editor-menu-enter-background px-1 font-sans text-[13px] text-editor-menu-enter-foreground leading-[21px] group-data-highlighted/item:[display:var(--editor-menu-enter-display)]"
    >
      Enter
    </kbd>
  );
}

/** A word after a row's label in a pill: "New", "Agent". */
export function MenuBadge({ children }: { children: ReactNode }) {
  return (
    <span
      data-slot="badge"
      className="flex-none rounded-[var(--editor-menu-badge-radius,4px)] bg-[var(--editor-menu-badge-background,var(--editor-menu-highlight))] px-[var(--editor-menu-badge-padding-x,4px)] py-[var(--editor-menu-badge-padding-y,2px)] font-medium text-[length:var(--editor-menu-badge-size,11px)] text-[var(--editor-menu-badge-foreground,var(--editor-accent))] leading-none"
    >
      {children}
    </span>
  );
}

/** A row's icon, label (with the match marked), detail, badge and shortcut. */
export function MenuRow({ option }: { option: CompletionOption<MenuCompletion> }) {
  const { icon, detail, shortcut, badge, action } = option.completion;
  return (
    <>
      {icon && (
        <span
          aria-hidden
          className="flex size-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none items-center justify-center text-editor-menu-icon-foreground group-data-highlighted/item:text-[var(--editor-menu-icon-highlight-foreground,inherit)]"
        >
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-1 items-center gap-(--editor-menu-description-gap)">
        <MenuLabel option={option} className="truncate" />
        {action && <span className="flex-none text-editor-menu-muted"> · {action}</span>}
        {detail && (
          <span className="flex-none text-[length:var(--editor-menu-detail-size,inherit)] text-editor-menu-muted [display:var(--editor-menu-description-display)]">
            {detail}
          </span>
        )}
        {badge && <MenuBadge>{badge}</MenuBadge>}
      </span>
      {shortcut && <Shortcut keys={shortcut} />}
    </>
  );
}

/**
 * Rows standing in for results a source is still searching for: an icon and a line of text each,
 * of different lengths, in --editor-menu-skeleton.
 */
export function MenuSkeleton({ rows = [0.55, 0.9, 0.7] }: { rows?: readonly number[] | undefined }) {
  return (
    <div data-slot="menu-skeleton" aria-hidden className="flex flex-col gap-(--editor-menu-item-spacing)">
      {rows.map((width, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows don't move.
          key={i}
          className="flex h-[var(--editor-menu-skeleton-height,calc(var(--editor-menu-item-height)+6px))] items-center gap-(--editor-menu-item-gap) px-(--editor-menu-item-padding-x)"
        >
          <span className="flex w-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none justify-center">
            <span className="h-[18px] w-4 rounded-[5px] bg-[var(--editor-menu-skeleton,light-dark(rgb(0_0_0/0.06),rgb(255_255_255/0.055)))]" />
          </span>
          <span
            className="h-3.5 rounded-[5px] bg-[var(--editor-menu-skeleton,light-dark(rgb(0_0_0/0.06),rgb(255_255_255/0.055)))]"
            style={{ width: `${width * 100}%`, maxWidth: "calc(100% - 2.5rem)" }}
          />
        </div>
      ))}
    </div>
  );
}
