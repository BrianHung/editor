"use client";

import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { type BlockChoice, type BlockLooks, commandOf, currentChoice, useBlockChoices, useRunnable } from "@/components/ui/block-types";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuTrigger,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip, KeyNames, keyLabels } from "@/components/ui/editor-tooltip";
import { toolbarButton, toolbarIcon, toolbarMenu, useMarks } from "@/components/ui/toolbar-buttons";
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
   * (`side="right"`), as Notion's Turn into does, and false for a button whose menu drops below.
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
 * focus back in the text, and so does Escape, as in Notion: the next Escape then
 * closes a toolbar over the selection and selects the block. With `escapeTo="button"`, Escape in a
 * menu the keys opened goes back to its button instead (`useMenuFocus`), as in a toolbar that stays.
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
  chevron = <EditorIcons.chevronDown aria-hidden className="size-(--editor-icon-size-sm) opacity-60" />,
  tooltip = true,
  shortcuts = false,
  ...props
}: BlockMenuProps) {
  const partProps = useContext(BubblePart);
  const view = useEditorView();
  const items = useBlockChoices({ ids, looks });
  // A block that wraps text (a list, a quote) says more than the paragraph inside it.
  const current = useEditorState((state) => currentChoice(state, items));
  const focus = useMenuFocus({ escapeTo });
  if (!items.length) return null;
  const button = (
    <Toolbar.Button
      data-slot="toolbar-menus-block-menu"
      render={<EditorMenuTrigger openOnHover={openOnHover} render={<Button variant="ghost" />} />}
      aria-label={current ? `${label}: ${current.label}` : label}
      className={className}
      {...props}
    >
      {trigger(current)}
      {chevron}
    </Toolbar.Button>
  );
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      {tooltip ? <EditorTooltip label={label}>{button}</EditorTooltip> : button}
      <EditorMenuContent
        {...partProps}
        data-menu="toolbar"
        aria-label={label}
        side={side}
        sideOffset={sideOffset}
        className={cn(toolbarMenu, contentClassName)}
        initialFocus={focus.initialFocus}
        finalFocus={focus.finalFocus}
      >
        <EditorMenuRadioGroup
          value={current?.type.id ?? null}
          onValueChange={(value: string) => {
            const command = commandOf(items.find((c) => c.type.id === value));
            if (!view || !command) return;
            command(view.state, view.dispatch, view);
          }}
        >
          <ChoiceItems items={items} current={current?.type.id} shortcuts={shortcuts} />
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** A menu's choices, each enabled while its command can run or it is the `current` one. Mounted only while the menu is open. */
function ChoiceItems({ items, current, shortcuts }: { items: BlockChoice[]; current?: string | undefined; shortcuts?: boolean | undefined }) {
  const runnable = useRunnable(items);
  const names = useContext(KeyNames);
  return items.map((choice) => (
    <EditorMenuRadioItem
      key={choice.type.id}
      value={choice.type.id}
      closeOnClick
      disabled={choice.type.id !== current && !runnable.includes(choice.type.id)}
      icon={choice.icon && <choice.icon className="size-4" />}
      shortcut={choice.shortcut ?? (shortcuts && choice.type.keys ? keyLabels(choice.type.keys, names) : undefined)}
      aria-label={choice.content ? choice.label : undefined}
    >
      {choice.content ?? choice.label}
    </EditorMenuRadioItem>
  ));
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
  const focus = useMenuFocus({ escapeTo: "text" });
  const say = usePhrase();
  const name = label ?? say("More");
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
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
      <EditorMenuContent
        {...partProps}
        data-menu="toolbar"
        aria-label={name}
        className={toolbarMenu}
        sideOffset={6}
        initialFocus={focus.initialFocus}
        finalFocus={focus.finalFocus}
      >
        {children}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** A mark as a `ToolbarMenu` item: its icon and label, toggling it on the selection. Shown when the schema has it. */
export function MarkItem({
  mark,
  className,
  onClick,
  ...props
}: Omit<ComponentProps<typeof EditorMenuItem>, "command"> & {
  /** The mark it toggles, by name: `"strong"`, `"code"`. */
  mark: string;
}) {
  const view = useEditorView();
  const [type] = useMarks([mark]);
  const say = usePhrase();
  if (!type) return null;
  return (
    <EditorMenuItem
      data-slot="toolbar-menus-mark-item"
      closeOnClick
      command={type.command}
      icon={<type.icon className="size-4" />}
      className={className}
      onClick={(event) => {
        onClick?.(event);
        if (view) type.command(view.state, view.dispatch, view);
      }}
      {...props}
    >
      {props.children ?? say(type.label)}
    </EditorMenuItem>
  );
}

/** A block type as a `ToolbarMenu` item, by id: turning the selection into one, or inserting it. Shown when the editor has it. */
export function BlockItem({
  id,
  label,
  className,
  onClick,
  ...props
}: Omit<ComponentProps<typeof EditorMenuItem>, "id"> & {
  /** The block type, by its id in the editor's block types. */
  id: string;
  /** The row's words; the block type's own label by default. */
  label?: string | undefined;
}) {
  const view = useEditorView();
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const command = commandOf(choice);
  if (!choice || !command) return null;
  return (
    <EditorMenuItem
      data-slot="toolbar-menus-block-item"
      closeOnClick
      icon={choice.icon && <choice.icon className="size-4" />}
      className={className}
      onClick={(event) => {
        onClick?.(event);
        if (view) command(view.state, view.dispatch, view);
      }}
      {...props}
    >
      {label ?? choice.label}
    </EditorMenuItem>
  );
}
