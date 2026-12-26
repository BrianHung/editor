// chatgpt's copy of registry/toolbar-menus.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import type { MenuItem } from "@editor-components/core";
import { useCommandState, useEditorState, useMenuItems, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { type BlockChoice, type BlockLooks, choiceItems, currentChoice, useBlockChoices } from "@/components/ui/block-types";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/registry/styles/chatgpt/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip, KeyNames, keyLabels } from "@/registry/styles/chatgpt/editor-tooltip";
import { commandOfItem, iconOf, toolbarButton, toolbarIcon, toolbarMenu, useMarks } from "@/registry/styles/chatgpt/toolbar-buttons";
import { cn } from "@/lib/utils";

/** What marks a menu as part of the bubble toolbar, so focus moving into it doesn't close the toolbar. */
const BubblePart = createContext<object>({});

/** Props to spread on a popup a button in `BubbleToolbar` opens, so focus moving into it doesn't close the toolbar. */
export const useBubblePart = () => useContext(BubblePart);

/** Marks the popups inside as part of the bubble toolbar: `useBubbleMenu().partProps`. */
export const BubblePartProvider = BubblePart.Provider;

/** Props for `BlockMenu`. */
export interface BlockMenuProps extends Omit<ComponentProps<typeof Toolbar.Button>, "children" | "command" | "active"> {
  /** The button's accessible name and the menu's, "Turn into". */
  label: string;
  /** The block types it offers, by id, in this order; by default every one "Turn into" can make. */
  ids?: readonly string[] | undefined;
  /** How it says some of them, by id: a style's own words, keys or icons. */
  looks?: BlockLooks | undefined;
  /** What the button shows, given the selection's current block type: its name or icon. */
  trigger: (current: BlockChoice | undefined) => ReactNode;
  /** Classes for the button, in place of a toolbar button's (`toolbarButton`). */
  className?: string | undefined;
  /** Classes for the menu's popup. */
  contentClassName?: string | undefined;
  /** Where focus goes when Escape closes a menu the keys opened: back to the text (the default), or its button. */
  escapeTo?: "button" | "text" | undefined;
  /** Which side of the button the menu opens on, and how far from it. */
  side?: "top" | "bottom" | "right" | undefined;
  /** The gap between the button and the menu, in pixels. Default 6. */
  sideOffset?: number | undefined;
  /**
   * Open while the pointer rests on the button, after Base UI's submenu delay, as a submenu does;
   * pressing still opens it, for touch and the keys. Default true for a row whose menu opens beside it
   * (`side="right"`), as Turn into does, and false for a button whose menu drops below.
   */
  openOnHover?: boolean | undefined;
  /** After the trigger's content; `null` for none. */
  chevron?: ReactNode | undefined;
  /** Name the button in a tooltip while the pointer rests on it. Default true. */
  tooltip?: boolean | undefined;
  /** Each row ends with the keys that make its type (`BlockType.keys`), unless `looks` gives its own. */
  shortcuts?: boolean | undefined;
}

/**
 * A toolbar button that opens a Base UI menu of the editor's block types (`useBlockChoices`): every
 * one "Turn into" can make, or those of `ids` (the lists). Picking one runs its `turnInto` and puts
 * focus back in the text, and so does Escape: the next Escape then
 * closes a toolbar over the selection and selects the block. With `escapeTo="button"`, Escape in a
 * menu the keys opened goes back to its button instead (`EditorMenu`'s), as in a toolbar that stays.
 */
export function BlockMenu({
  label,
  ids,
  looks,
  trigger,
  className = toolbarButton,
  contentClassName,
  escapeTo = "text",
  side = "bottom",
  sideOffset = 6,
  openOnHover = side === "right",
  chevron = <EditorIcons.dropdown aria-hidden />,
  tooltip = true,
  shortcuts = false,
  ...props
}: BlockMenuProps) {
  const partProps = useContext(BubblePart);
  const items = useBlockChoices({ ids, looks });
  // A block that wraps text (a list, a quote) says more than the paragraph inside it.
  const current = useEditorState((state) => currentChoice(state, items));
  if (!items.length) return null;
  const button = (
    <Toolbar.Button
      data-slot="toolbar-menus-block-menu"
      render={<EditorMenuTrigger openOnHover={openOnHover} render={<Button variant="ghost" />} />}
      // The menu, then what the line is now, unless that is the menu's own name.
      aria-label={current && current.label !== label ? `${label}: ${current.label}` : label}
      className={className}
      {...props}
    >
      {trigger(current)}
      {chevron}
    </Toolbar.Button>
  );
  return (
    <EditorMenu escapeTo={escapeTo}>
      {tooltip ? <EditorTooltip label={label}>{button}</EditorTooltip> : button}
      <EditorMenuContent
        {...partProps}
        data-menu="toolbar"
        aria-label={label}
        side={side}
        sideOffset={sideOffset}
        className={cn(toolbarMenu, contentClassName)}
      >
        <Choices items={items} current={current?.type.id} shortcuts={shortcuts} />
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * A menu's choices as radio items (`useMenuItems`), each enabled while its command can run or it is
 * the `current` one; picking one runs it. Mounted only while the menu is open.
 */
function Choices({ items, current, shortcuts }: { items: BlockChoice[]; current?: string | undefined; shortcuts?: boolean | undefined }) {
  const states = useMenuItems(useMemo(() => choiceItems(items), [items]));
  const names = useContext(KeyNames);
  return (
    <EditorMenuRadioGroup value={current ?? null} onValueChange={(value: string) => states.find((s) => s.item.name === value)?.run()}>
      {items.map((choice) => (
        <EditorMenuRadioItem
          key={choice.type.id}
          value={choice.type.id}
          disabled={choice.type.id !== current && !states.find((s) => s.item.name === choice.type.id)?.enabled}
          icon={choice.icon && <choice.icon className="size-4" />}
          shortcut={choice.shortcut ?? (shortcuts && choice.type.shortcut ? keyLabels(choice.type.shortcut, names) : undefined)}
          aria-label={choice.content ? choice.label : undefined}
        >
          {choice.content ?? choice.label}
        </EditorMenuRadioItem>
      ))}
    </EditorMenuRadioGroup>
  );
}

/**
 * A toolbar button that opens a menu of more, "…" by default: what doesn't fit in the row, as
 * `MarkItem`s and `BlockItem`s. A pick runs, and focus goes back to the text.
 */
export function ToolbarMenu({
  label,
  trigger,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Toolbar.Button>, "command" | "active"> & {
  /** The button's accessible name and tooltip. Default "More". */
  label?: string | undefined;
  /** What the button shows; "…" by default. */
  trigger?: ReactNode | undefined;
}) {
  const partProps = useContext(BubblePart);
  const say = usePhrase();
  const name = label ?? say("More");
  return (
    <EditorMenu escapeTo="text">
      <EditorTooltip label={name}>
        <Toolbar.Button
          data-slot="toolbar-menus-menu"
          render={<EditorMenuTrigger render={<Button variant="ghost" />} />}
          aria-label={name}
          className={cn(toolbarButton, className)}
          {...props}
        >
          {trigger ?? <EditorIcons.more className={toolbarIcon} />}
        </Toolbar.Button>
      </EditorTooltip>
      <EditorMenuContent {...partProps} data-menu="toolbar" aria-label={name} className={toolbarMenu} sideOffset={6}>
        {children}
      </EditorMenuContent>
    </EditorMenu>
  );
}

type MenuRowProps = Omit<ComponentProps<typeof EditorMenuItem>, "id">;

/** An item as a `ToolbarMenu` row (`useCommandState`): a click runs it, and focus goes back to the text. */
function CommandRow({ item, onClick, ...props }: MenuRowProps & { item: MenuItem }) {
  const state = useCommandState(item);
  return (
    <EditorMenuItem
      closeOnClick
      disabled={!state.enabled}
      onClick={(event) => {
        onClick?.(event);
        state.run();
      }}
      {...props}
    />
  );
}

/** A mark as a `ToolbarMenu` item: its icon and label, toggling it on the selection. Shown when the schema has it. */
export function MarkItem({
  mark,
  children,
  ...props
}: Omit<MenuRowProps, "command"> & {
  /** The mark it toggles, by name: `"strong"`, `"code"`. */
  mark: string;
}) {
  const [item] = useMarks([mark]);
  const say = usePhrase();
  if (!item) return null;
  const Icon = iconOf(item);
  return (
    <CommandRow data-slot="toolbar-menus-mark-item" item={item} command={commandOfItem(item)} icon={Icon && <Icon className="size-4" />} {...props}>
      {children ?? say(item.label)}
    </CommandRow>
  );
}

/** A block type as a `ToolbarMenu` item, by id: turning the selection into one, or inserting it. Shown when the editor has it. */
export function BlockItem({
  id,
  label,
  ...props
}: MenuRowProps & {
  /** The block type, by its id in the editor's block types. */
  id: string;
  /** The row's words; the block type's own label by default. */
  label?: string | undefined;
}) {
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const item = useMemo(() => (choice ? choiceItems([choice])[0] : undefined), [choice]);
  if (!choice || !item) return null;
  return (
    <CommandRow data-slot="toolbar-menus-block-item" item={item} icon={choice.icon && <choice.icon className="size-4" />} {...props}>
      {label ?? choice.label}
    </CommandRow>
  );
}
