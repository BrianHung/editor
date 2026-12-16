"use client";

import { Menu } from "@base-ui/react/menu";
import type { NamedCommand } from "@editor-components/core";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode } from "react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { ariaKeyShortcuts, useShortcut } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";
import { highlightedMuted, menuItem } from "./editor-menu-surface";

export interface EditorMenuItemProps extends Omit<ComponentProps<typeof Menu.Item>, "className"> {
  className?: string | undefined;
  /** Before the label. */
  icon?: ReactNode | undefined;
  /** After the label, in the muted color: "Upload from computer". Shown as the style says (--editor-menu-description-display). */
  description?: ReactNode | undefined;
  /** At the end: a key, `⌘U` or `["⌘", "U"]`, for an action no named command runs. */
  shortcut?: string | readonly string[] | undefined;
  /** The command the item runs, whose keys, read from the editor's keymap, show at its end in place of `shortcut`. Inside an editor. */
  command?: NamedCommand | undefined;
}

/** One action. */
export const EditorMenuItem = forwardRef<ComponentRef<typeof Menu.Item>, EditorMenuItemProps>(function EditorMenuItem({ command, ...props }, ref) {
  return command ? <BoundItem ref={ref} command={command} {...props} /> : <Item ref={ref} {...props} />;
});

type ItemProps = Omit<EditorMenuItemProps, "command"> & { aria?: string | undefined };

const Item = forwardRef<ComponentRef<typeof Menu.Item>, ItemProps>(function Item({ className, icon, description, shortcut, aria, children, ...props }, ref) {
  return (
    <Menu.Item ref={ref} aria-keyshortcuts={aria ?? (shortcut && itemKeys(shortcut))} {...props} className={cn(menuItem, className)}>
      <ItemContent icon={icon} description={description} shortcut={shortcut}>
        {children}
      </ItemContent>
    </Menu.Item>
  );
});

/** An item whose shortcut is its command's keys in the editor. */
const BoundItem = forwardRef<ComponentRef<typeof Menu.Item>, ItemProps & { command: NamedCommand }>(function BoundItem({ command, shortcut, ...props }, ref) {
  const bound = useShortcut(command);
  return <Item ref={ref} shortcut={bound?.keys ?? shortcut} aria={bound?.aria} {...props} />;
});

/** A row's icon, label, description and shortcut, for every kind of item and a submenu's trigger. */
export function ItemContent({ icon, description, shortcut, children }: Pick<ItemProps, "icon" | "description" | "shortcut" | "children">) {
  return (
    <>
      {icon && (
        <span
          aria-hidden
          className="flex size-[var(--editor-menu-item-icon-size,var(--editor-menu-icon-glyph-size))] flex-none items-center justify-center text-editor-menu-icon-foreground group-data-highlighted/item:text-inherit"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">
        {children}
        {description && (
          <>
            {" "}
            <span className="ml-(--editor-menu-description-gap) text-editor-menu-muted [display:var(--editor-menu-description-display)]">{description}</span>
          </>
        )}
      </span>
      {shortcut && <Shortcut keys={shortcut} />}
    </>
  );
}

/** A shortcut's keys: each symbol is one, and a key's name, `Del`, is one. */
const splitKeys = (shortcut: string) => (/^\w+$/.test(shortcut) ? [shortcut] : [...shortcut]);

/** An item's shortcut as `aria-keyshortcuts` names it: `⌘⇧S` is `Meta+Shift+S`, `Del` is `Delete`. */
const itemKeys = (shortcut: string | readonly string[]) => ariaKeyShortcuts(typeof shortcut === "string" ? splitKeys(shortcut) : shortcut);

/**
 * A key at an item's end, `⌘U`; each key in its own `<kbd>`, boxed --editor-menu-key-size square
 * with --editor-menu-key-border and -radius where a style sets them (unset, none). Hidden from screen readers, which hear the item's `aria-keyshortcuts`.
 */
function Shortcut({ keys }: { keys: string | readonly string[] }) {
  return (
    <kbd
      aria-hidden
      data-slot="shortcut"
      className={`ml-auto flex flex-none gap-(--editor-menu-shortcut-gap) font-(--editor-menu-shortcut-weight) font-sans text-(length:--editor-menu-shortcut-size) tracking-(--editor-menu-shortcut-tracking) text-[var(--editor-menu-shortcut-color,var(--editor-menu-muted))] ${highlightedMuted}`}
    >
      {(typeof keys === "string" ? splitKeys(keys) : keys).map((key, i) => (
        <kbd
          // biome-ignore lint/suspicious/noArrayIndexKey: a shortcut's keys don't move.
          key={i}
          className="flex h-(--editor-menu-key-size,auto) w-(--editor-menu-key-size,auto) items-center justify-center rounded-[var(--editor-menu-key-radius,0)] font-[inherit] [border:var(--editor-menu-key-border,none)]"
        >
          {key}
        </kbd>
      ))}
    </kbd>
  );
}

/** A line between groups of items. */
export const EditorMenuSeparator = forwardRef<ComponentRef<typeof Menu.Separator>, ComponentProps<typeof Menu.Separator>>(function EditorMenuSeparator(
  { className, ...props },
  ref,
) {
  return (
    <Menu.Separator
      ref={ref}
      {...props}
      className={cn(
        "mx-[var(--editor-menu-separator-inset,calc(var(--editor-menu-padding-inline)*-1))] mt-(--editor-menu-separator-margin) mb-[var(--editor-menu-separator-margin-after,var(--editor-menu-separator-margin))] h-[var(--editor-menu-separator-height,var(--editor-menu-border-width))] bg-editor-menu-separator",
        className,
      )}
    />
  );
});

/** A group's heading. */
export const EditorMenuLabel = forwardRef<ComponentRef<typeof Menu.GroupLabel>, ComponentProps<typeof Menu.GroupLabel>>(function EditorMenuLabel(
  { className, ...props },
  ref,
) {
  return (
    <Menu.GroupLabel
      ref={ref}
      {...props}
      className={cn(
        "p-[var(--editor-menu-label-padding,6px_var(--editor-menu-item-padding-x)_4px)] font-(--editor-menu-group-label-weight) text-(length:--editor-menu-group-label-size) text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))] leading-[var(--editor-menu-group-label-line-height,1.2)]",
        className,
      )}
    />
  );
});

export const EditorMenuRadioGroup = Menu.RadioGroup;

/** One of a set, checked while it is the current one (`menuitemradio`, `aria-checked`). */
export const EditorMenuRadioItem = forwardRef<ComponentRef<typeof Menu.RadioItem>, EditorMenuItemProps & ComponentProps<typeof Menu.RadioItem>>(
  function EditorMenuRadioItem({ className, icon, description, shortcut, children, ...props }, ref) {
    return (
      <Menu.RadioItem ref={ref} aria-keyshortcuts={shortcut && itemKeys(shortcut)} {...props} className={cn(menuItem, className)}>
        <ItemContent icon={icon} description={description}>
          {children}
        </ItemContent>
        <Menu.RadioItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
          <EditorIcons.check aria-hidden className="size-4" />
        </Menu.RadioItemIndicator>
        {shortcut && <Shortcut keys={shortcut} />}
      </Menu.RadioItem>
    );
  },
);

/**
 * An item that turns something on and off (`menuitemcheckbox`, `aria-checked`): a check while on, or
 * with `indicator="switch"` a switch at its end (the --editor-switch-* tokens).
 */
export const EditorMenuCheckboxItem = forwardRef<
  ComponentRef<typeof Menu.CheckboxItem>,
  Omit<EditorMenuItemProps, "shortcut"> & ComponentProps<typeof Menu.CheckboxItem> & { indicator?: "check" | "switch" | undefined }
>(function EditorMenuCheckboxItem({ className, icon, description, indicator = "check", children, ...props }, ref) {
  return (
    <Menu.CheckboxItem ref={ref} {...props} className={cn(menuItem, className)}>
      <ItemContent icon={icon} description={description}>
        {children}
      </ItemContent>
      {indicator === "switch" ? (
        <span
          aria-hidden
          data-slot="editor-menu-switch"
          className="flex h-(--editor-switch-height) w-(--editor-switch-width) flex-none rounded-full bg-[var(--editor-switch-background,var(--editor-border))] p-(--editor-switch-padding) transition-[background] duration-200 group-data-checked/item:bg-[var(--editor-switch-checked-background,var(--editor-accent))]"
        >
          <span className="aspect-square h-full rounded-full bg-(--editor-switch-thumb) transition-transform duration-200 ease-out group-data-checked/item:translate-x-[calc(var(--editor-switch-width)-var(--editor-switch-height))] motion-reduce:transition-none" />
        </span>
      ) : (
        <Menu.CheckboxItemIndicator keepMounted={false} data-slot="editor-menu-check" className="flex-none">
          <EditorIcons.check aria-hidden className="size-4" />
        </Menu.CheckboxItemIndicator>
      )}
    </Menu.CheckboxItem>
  );
});
