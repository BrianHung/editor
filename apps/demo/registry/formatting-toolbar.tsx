"use client";

import { Popover } from "@base-ui/react/popover";
import { clearFormatting, defineCommand, isActive, isDOMElement, type NamedCommand, Priority } from "@editor-components/core";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { toggleBlockquote } from "@editor-components/extensions/blockquote";
import { toggleBulletList, toggleOrderedList } from "@editor-components/extensions/list";
import { toggleBold } from "@editor-components/extensions/bold";
import { toggleCode } from "@editor-components/extensions/code";
import { toggleItalic } from "@editor-components/extensions/italic";
import { toggleStrike } from "@editor-components/extensions/strike";
import { toggleUnderline } from "@editor-components/extensions/underline";
import { setCodeBlock } from "@editor-components/code-block";
import { editLink } from "@editor-components/link-popover";
import { type Palette, toggleHighlight } from "@editor-components/extensions/color";
import { insertMathInline } from "@editor-components/math";
import {
  useEditorState,
  useEditorView,
  useExtension,
  useIsomorphicLayoutEffect,
  useLatest,
  useMergedRef,
  useMode,
  usePortalContainer,
  type VirtualAnchor,
} from "@editor-components/react";
import { bubbleMenuOf, defineBubbleMenu } from "@editor-components/toolbar";
import { Toolbar, useBubbleMenu } from "@editor-components/toolbar/react";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  forwardRef,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { type BlockChoice, type BlockLooks, currentChoice, listTypes, useBlockChoices } from "@/components/ui/block-types";
import { ColorMenu } from "@/components/ui/color-menu";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuTrigger,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorTooltip, KeyNames, keyLabels } from "@/components/ui/editor-tooltip";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/** A mark the toolbar offers: its name in the schema, its label, icon, and the command whose keys its tooltip names. */
export interface MarkType {
  mark: string;
  label: string;
  icon: EditorIcon;
  command: NamedCommand;
}

const MARKS: MarkType[] = [
  { mark: "strong", label: "Bold", icon: EditorIcons.bold, command: toggleBold },
  { mark: "em", label: "Italic", icon: EditorIcons.italic, command: toggleItalic },
  { mark: "underline", label: "Underline", icon: EditorIcons.underline, command: toggleUnderline },
  { mark: "strike", label: "Strikethrough", icon: EditorIcons.strikethrough, command: toggleStrike },
  { mark: "code", label: "Code", icon: EditorIcons.code, command: toggleCode },
];

/** A toolbar button, sized and colored by the --editor-toolbar-* tokens. */
export const toolbarButton =
  "inline-flex h-(--editor-toolbar-button-size) min-w-(--editor-toolbar-button-size) items-center justify-center gap-0.5 rounded-editor-toolbar-button px-1 text-editor-toolbar-foreground outline-none transition-[color,background-color,box-shadow] duration-(--editor-toolbar-button-duration) motion-reduce:transition-none hover:bg-editor-toolbar-hover hover:text-[var(--editor-toolbar-hover-foreground,var(--editor-toolbar-foreground))] focus-visible:editor-focus-ring aria-disabled:opacity-40 data-active:bg-[var(--editor-toolbar-active-background,var(--editor-toolbar-hover))] data-active:text-editor-toolbar-active data-active:hover:bg-[var(--editor-toolbar-active-hover,var(--editor-toolbar-hover))] data-popup-open:bg-editor-toolbar-hover";
const icon = "size-(--editor-toolbar-icon-size)";
/** A line between groups of toolbar buttons. */
const separatorClass = "mx-0.5 my-1 w-px self-stretch bg-editor-toolbar-border";

/** A line between groups of buttons, in the toolbar's border color: `Toolbar.Separator`, styled. */
export const ToolbarSeparator = forwardRef<ComponentRef<typeof Toolbar.Separator>, ComponentProps<typeof Toolbar.Separator>>(function ToolbarSeparator(
  { className, ...props },
  ref,
) {
  return <Toolbar.Separator ref={ref} className={cn(separatorClass, className)} {...props} />;
});

/** A button's tooltip: its label, then the keys its command is bound to in the editor. */
function Hint({ label, command, children }: { label: string; command?: NamedCommand | undefined; children: ReactElement }) {
  return (
    <EditorTooltip label={label} command={command}>
      {children}
    </EditorTooltip>
  );
}

/** The marks the toolbar knows, of those asked for, in that order. Give them a style's words with `restyle`. */
export const markTypes = (names: readonly string[]): MarkType[] => names.flatMap((name) => MARKS.filter((m) => m.mark === name));

/** The marks the editor's schema has, of those asked for. */
const useMarks = (names: string[]) => {
  const schema = useEditorState((state) => state.schema);
  return markTypes(names).filter((m) => schema.marks[m.mark]);
};

/** Buttons for the marks the editor has. Pass `marks` to choose and order them. */
export function MarkButtons({ marks = MARKS.map((m) => m.mark) }: { marks?: string[] | undefined }) {
  return useMarks(marks).map((m) => (
    <Hint key={m.mark} label={m.label} command={m.command}>
      <Toolbar.Mark mark={m.mark} aria-label={m.label} className={toolbarButton}>
        <m.icon className={icon} />
      </Toolbar.Mark>
    </Hint>
  ));
}

export interface FormattingToolbarProps {
  className?: string | undefined;
  /**
   * Your own buttons instead of the default row: `MarkButtons`, `ListButtons`, `BlockTypeButton`,
   * `LinkButton`, `ColorMenu` and the rest, in any order. Leave `ColorMenu` out for a row without color.
   */
  children?: ReactNode | undefined;
  /**
   * The marks the default row offers, in order; those the schema lacks are left out. A link is
   * `LinkButton`, not a mark here. Not read when you give `children`: give `MarkButtons` its own
   * `marks`. Default bold, italic, underline, strikethrough and code.
   */
  marks?: string[] | undefined;
  /**
   * The colors the default row's color menu offers. Not read when you give `children`: give
   * `ColorMenu` its own `palette`. Default `palette` from color-palette.
   */
  palette?: Palette | undefined;
  /**
   * Folded behind a toggle, as a chat box's formatting is: the toggle ("Show formatting", `Aa`) unfolds
   * the row in its place, and the row ends with one that folds it again. It unfolds by itself once
   * the text is formatted, a mark typed (`*bold*`) or a list started.
   */
  collapsible?: boolean | undefined;
}

/** Whether the text is formatted: a mark on some of it, or a block other than a paragraph. For a message's few lines. */
const formatted = (state: EditorState) => {
  let found = false;
  state.doc.descendants((node) => {
    if (node.marks.length || (node.isBlock && node.type.name !== "paragraph")) found = true;
    return !found;
  });
  return found;
};

/** A formatting row, for above a message box or anywhere: the marks, then color when the editor has it, or the buttons you give it. */
export function FormattingToolbar({ className, children, marks, palette, collapsible = false }: FormattingToolbarProps) {
  const [open, setOpen] = useState(!collapsible);
  const unfold = useEditorState((state) => collapsible && formatted(state));
  useEffect(() => {
    if (unfold) setOpen(true);
  }, [unfold]);
  const fold = collapsible && (
    <EditorTooltip label={open ? "Hide formatting" : "Show formatting"}>
      <Toolbar.Button
        aria-label={open ? "Hide formatting" : "Show formatting"}
        aria-expanded={open}
        data-slot="formatting-toggle"
        className={toolbarButton}
        command={() => true}
        onClick={() => setOpen(!open)}
      >
        {open ? <EditorIcons.chevronLeft className="size-3" /> : <EditorIcons.text className={icon} />}
      </Toolbar.Button>
    </EditorTooltip>
  );
  return (
    // Narrower than its buttons, on a phone, the row scrolls rather than run under what follows it.
    <Toolbar.Root
      aria-label="Formatting"
      className={cn("flex min-w-0 items-center gap-(--editor-toolbar-gap) overflow-x-auto [scrollbar-width:none] *:flex-none", className)}
    >
      {open &&
        (children ?? (
          <>
            <MarkButtons marks={marks} />
            <ColorMenu palette={palette} className={toolbarButton} />
          </>
        ))}
      {fold}
    </Toolbar.Root>
  );
}

const TEXT = ["text"];

export interface BlockTypeButtonProps {
  /** The block type's id: `"bulleted-list"`, `"heading-2"`. */
  id: string;
  /** Its tooltip. Default the type's label. */
  label?: string | undefined;
}

/** The named commands that make block types, by id, whose keys a block type's button names. */
const BLOCK_COMMANDS: Readonly<Record<string, NamedCommand>> = {
  "bulleted-list": toggleBulletList,
  "numbered-list": toggleOrderedList,
  quote: toggleBlockquote,
  code: setCodeBlock,
};

/**
 * A button for one block type, by its id (`"bulleted-list"`, `"heading-2"`, `"divider"`; Block
 * Types lists them): on while the selection is in one, and pressed again, back to text; one that
 * only goes in (a divider) is inserted. Shown when the editor has the type.
 */
export function BlockTypeButton({ id, label }: BlockTypeButtonProps) {
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const [text] = useBlockChoices({ ids: TEXT });
  const on = useEditorState((state) => (choice ? currentChoice(state, [choice]) === choice : false));
  const command = on ? text?.type.turnInto : commandOf(choice);
  if (!choice || !commandOf(choice)) return null;
  const Icon = choice.icon;
  return (
    <Hint label={label ?? choice.label} command={BLOCK_COMMANDS[id]}>
      <Toolbar.Button aria-label={choice.label} className={toolbarButton} active={on} command={command ?? (() => false)}>
        {Icon ? <Icon className={icon} /> : choice.label}
      </Toolbar.Button>
    </Hint>
  );
}

/** A button for each list the editor has: bulleted, numbered, to-do. */
export function ListButtons() {
  return listTypes.map((id) => <BlockTypeButton key={id} id={id} />);
}

/** What marks a menu as part of the bubble toolbar, so focus moving into it doesn't close the toolbar. */
const BubblePart = createContext<object>({});

/** Props to spread on a popup a button in `BubbleToolbar` opens, so focus moving into it doesn't close the toolbar. */
export const useBubblePart = () => useContext(BubblePart);

/** Props for `BlockMenu`. */
export interface BlockMenuProps {
  label: string;
  /** The block types it offers, by id, in this order; by default every one "Turn into" can make. */
  ids?: readonly string[] | undefined;
  /** How it says some of them, by id: a style's own words, keys or icons. */
  looks?: BlockLooks | undefined;
  trigger: (current: BlockChoice | undefined) => ReactNode;
  /** Classes for the button; a toolbar button's by default. */
  className?: string | undefined;
  contentClassName?: string | undefined;
  /** Where focus goes when Escape closes a menu the keys opened: back to the text (the default), or its button. */
  escapeTo?: "button" | "text" | undefined;
  /** Which side of the button the menu opens on, and how far from it. */
  side?: "top" | "bottom" | "right" | undefined;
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
  chevron = <EditorIcons.chevronDown aria-hidden className="size-3 opacity-60" />,
  tooltip = true,
  shortcuts = false,
}: BlockMenuProps) {
  const partProps = useContext(BubblePart);
  const view = useEditorView();
  const items = useBlockChoices({ ids, looks });
  // A block that wraps text (a list, a quote) says more than the paragraph inside it.
  const current = useEditorState((state) => currentChoice(state, items));
  const focus = useMenuFocus({ escapeTo });
  if (!items.length) return null;
  const button = (
    <EditorMenuTrigger aria-label={current ? `${label}: ${current.label}` : label} className={className} openOnHover={openOnHover}>
      {trigger(current)}
      {chevron}
    </EditorMenuTrigger>
  );
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      {tooltip ? <Hint label={label}>{button}</Hint> : button}
      <EditorMenuContent
        {...partProps}
        data-slot="toolbar-menu"
        data-menu="toolbar"
        aria-label={label}
        side={side}
        sideOffset={sideOffset}
        className={cn("w-[var(--editor-toolbar-menu-width,auto)] min-w-[var(--editor-toolbar-menu-min-width,11rem)]", contentClassName)}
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

/** What picking a block type in a menu runs: its `turnInto`, or for one that only goes in, its `insert`. */
export const commandOf = (choice: BlockChoice | undefined): Command | undefined => choice && (choice.type.turnInto ?? choice.type.insert);

/** The ids of the choices whose commands can run now, by a dry run of each. */
export const useRunnable = (choices: BlockChoice[], run: (state: EditorState, command: Command) => boolean = (state, command) => command(state)) =>
  useEditorState(
    (state) =>
      choices
        .filter((c) => {
          const command = commandOf(c);
          return !!command && run(state, command);
        })
        .map((c) => c.type.id),
    (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  );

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

export interface BubbleToolbarProps {
  className?: string | undefined;
  /**
   * After the selection (the default): below where it ends, `offset` from its end on both axes, so it never
   * covers the line above. Or centered over the selection (`above`). Or `beside` the text column,
   * `offset` right of it and level with the selection's first line, where what the text scrolls in
   * has room for it, and after the selection where it hasn't. On a phone it docks at the foot of the
   * screen, above the keyboard, whichever.
   */
  placement?: "after" | "above" | "beside" | undefined;
  /** How far from the selection, or beside the column from it, in pixels. Default 16 after and beside, 8 above. */
  offset?: number | undefined;
  /** The marks to offer, in order; those the schema lacks are left out. */
  marks?: string[] | undefined;
  /** Opens your link popover for the selection (`openLinkEditor` from `@editor-components/link-popover`). The button shows when this is set and the schema has links. */
  onLink?: ((view: EditorView) => void) | undefined;
  /**
   * Comments on the selection: anchor a thread to it (`addComment` from `@editor-components/comments`)
   * and open your composer. The Comment button shows when this is set, in the comment mode too.
   */
  onComment?: ((view: EditorView) => void) | undefined;
  /** Your actions after the formatting: comment, Ask AI. */
  actions?: ReactNode | undefined;
  /** The colors the color menu offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** Your own buttons instead of the default row: `BlockMenu`, `MarkButtons`, `LinkButton`, in any order. */
  children?: ReactNode | undefined;
}

/** The link button: opens `onLink` for the selection; its tooltip names `editLink`'s keys. Shown when the schema has links. */
export function LinkButton({ onLink }: { onLink: (view: EditorView) => void }) {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.link);
  const linked = useEditorState((state) => isActive(state, "link"));
  if (!has) return null;
  return (
    <Hint label="Link" command={editLink}>
      <Toolbar.Button
        aria-label="Link"
        className={toolbarButton}
        active={linked}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The popover takes focus, so the text doesn't get it back.
          e.preventDefault();
          if (view) onLink(view);
        }}
      >
        <EditorIcons.link className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

const bubbleMenu = defineBubbleMenu();

/** Comment on the selection, ⌘⇧M: `BubbleToolbar`'s `onComment`. Move it with `commentOnSelection.bind(keys)`. */
export const commentOnSelection = defineCommand({ name: "commentOnSelection", keys: ["Mod-Shift-m"], priority: Priority.default });

/**
 * A toolbar for selected text, in a Base UI popover after the selection: "Turn into", the marks, a link, color,
 * quote and code block, a list menu, and your actions. It offers only what the editor's schema
 * has. In the comment mode it shows only your actions. From the text, Alt+F10 moves focus into it,
 * the arrows move along it, and Escape goes back. Adds `defineBubbleMenu` while mounted.
 */
export function BubbleToolbar(props: BubbleToolbarProps) {
  useExtension(bubbleMenu);
  const onComment = useLatest(props.onComment);
  const keys = useMemo(
    () =>
      commentOnSelection.handler((state, _, view) => {
        if (state.selection.empty || !view || !onComment.current) return false;
        onComment.current(view);
        return true;
      }),
    [],
  );
  useExtension(keys);
  const ready = useEditorState((state) => bubbleMenuOf(state) !== null);
  return ready ? <Bubble {...props} /> : null;
}

/**
 * Where a toolbar `beside` the text column goes: a line at the column's end, level with the
 * selection, while what the text scrolls in has room for the toolbar after it; else null. The column
 * ends where the top-level block the selection starts in does.
 */
function useBesideColumn(active: boolean, selection: VirtualAnchor | null, popup: HTMLElement | null, gap: number): VirtualAnchor | null {
  const view = useEditorView();
  const [fits, setFits] = useState(false);
  const columnEnd = useCallback(() => {
    if (!view) return 0;
    const { $from } = view.state.selection;
    const block = $from.depth ? view.nodeDOM($from.before(1)) : null;
    return (isDOMElement(block) ? block : view.dom).getBoundingClientRect().right;
  }, [view]);
  useIsomorphicLayoutEffect(() => {
    // Again for each selection: it may start in a block whose column ends elsewhere.
    if (!active || !view || !popup || !selection) return;
    const room = (scrollerOf(view.dom)?.getBoundingClientRect().right ?? document.documentElement.clientWidth) - columnEnd();
    setFits(room >= gap + popup.offsetWidth);
  }, [active, view, popup, selection, gap, columnEnd]);
  return useMemo(
    () =>
      active && fits && selection
        ? {
            ...selection,
            getBoundingClientRect: () => {
              const line = selection.getBoundingClientRect();
              return new DOMRect(columnEnd(), line.y, 0, line.height);
            },
          }
        : null,
    [active, fits, selection, columnEnd],
  );
}

const PHONE = "(max-width: 639px)";

/**
 * On a phone, the foot of what shows above the keyboard (the visual viewport), for the toolbar to
 * dock to, where a thumb reaches it and it covers no text; null on a wider screen.
 */
function useDock() {
  const phone = useSyncExternalStore(
    (changed) => {
      const query = matchMedia(PHONE);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(PHONE).matches,
    () => false,
  );
  // The keyboard coming up resizes the visual viewport, not the window: a new anchor repositions it.
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!phone || !viewport) return;
    const move = () => setMoved((n) => n + 1);
    viewport.addEventListener("resize", move);
    viewport.addEventListener("scroll", move);
    return () => {
      viewport.removeEventListener("resize", move);
      viewport.removeEventListener("scroll", move);
    };
  }, [phone]);
  return useMemo(
    () =>
      phone && {
        moved,
        getBoundingClientRect: () => {
          const viewport = window.visualViewport;
          return new DOMRect(viewport?.offsetLeft ?? 0, viewport ? viewport.offsetTop + viewport.height : innerHeight, viewport?.width ?? innerWidth, 0);
        },
      },
    [phone, moved],
  );
}

function Bubble({ className, placement = "after", offset, marks, onLink, onComment, actions, palette, children }: BubbleToolbarProps) {
  const { open: shown, anchor, endAnchor, popupProps, partProps } = useBubbleMenu();
  // In the comment mode only Comment and your actions show, as formatting would edit; with neither, nothing does.
  const commenting = useMode() === "comment";
  const open = shown && (!commenting || !!actions || !!onComment);
  const container = usePortalContainer();
  const view = useEditorView();
  const dock = useDock();
  const gap = offset ?? (placement === "above" ? 8 : 16);
  const [popup, setPopup] = useState<HTMLElement | null>(null);
  const popupRef = useMergedRef(popupProps.ref, setPopup);
  const beside = useBesideColumn(placement === "beside" && open && !dock, anchor, popup, gap);
  const after = placement === "after" || (placement === "beside" && !beside);
  // The gap along the line is in the anchor: as an align offset, shifting to stay on screen would take it back.
  const afterEnd = useMemo(
    () =>
      endAnchor && {
        ...endAnchor,
        getBoundingClientRect: () => {
          const end = endAnchor.getBoundingClientRect();
          return new DOMRect(end.x + gap, end.y, end.width, end.height);
        },
      },
    [endAnchor, gap],
  );
  return (
    <Popover.Root open={open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={dock || beside || (after ? afterEnd : anchor)}
          side={dock ? "top" : beside ? "right" : after ? "bottom" : "top"}
          align={!dock && (after || beside) ? "start" : "center"}
          sideOffset={dock ? 8 : gap}
          collisionPadding={8}
          // Above the selection it stays inside what the text scrolls in, flipping under the selection
          // rather than cover a panel's header, and hides once the selection scrolls out of sight. A
          // panel after it opens downward, past the scroller's end if it must, as a page's menus do,
          // and stays while it is scrolled to.
          collisionBoundary={(open && !after && !dock && view && scrollerOf(view.dom)) || undefined}
          // Shifted along the line to stay on screen, a row after the selection near the edge of a
          // phone keeps the screen's width, rather than the sliver left after the selection.
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className={cn("z-50", !after && !dock && "data-anchor-hidden:invisible")}
        >
          <Popover.Popup
            {...popupProps}
            ref={popupRef}
            initialFocus={false}
            finalFocus={false}
            role="presentation"
            // Appears by the --editor-toolbar-duration, -delay, -easing and -scale tokens; goes at once.
            className="origin-(--transform-origin) font-editor outline-none transition-[opacity,scale] delay-(--editor-toolbar-delay) duration-(--editor-toolbar-duration) ease-(--editor-toolbar-easing) data-starting-style:scale-(--editor-toolbar-scale) data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {/* No wider than the room beside the selection: on a phone the buttons scroll, fading at the ends. */}
            <Toolbar.Root
              aria-label="Formatting"
              className={cn(
                "editor-scroll-fade flex max-w-(--available-width) items-center gap-(--editor-toolbar-gap) overflow-x-auto overflow-y-hidden [scrollbar-width:none] *:flex-none rounded-editor-toolbar border-(length:--editor-toolbar-border-width) border-editor-toolbar-border bg-editor-toolbar-background p-[var(--editor-toolbar-padding,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline))] text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              <BubblePart.Provider value={partProps}>
                {commenting ? (
                  <>
                    {onComment && <CommentButton onComment={onComment} />}
                    {actions}
                  </>
                ) : (
                  (children ?? <DefaultButtons marks={marks} onLink={onLink} onComment={onComment} actions={actions} palette={palette} />)
                )}
              </BubblePart.Provider>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The default row, with what Notion's toolbar offers: "Turn into", the marks, a link, an equation,
 * color and Clear formatting, then quote, code block and lists, then Comment and your actions.
 */
function DefaultButtons({ marks, onLink, onComment, actions, palette }: Pick<BubbleToolbarProps, "marks" | "onLink" | "onComment" | "actions" | "palette">) {
  const partProps = useContext(BubblePart);
  return (
    <>
      <BlockMenu label="Turn into" trigger={(current) => <span className="px-0.5 text-(length:--editor-menu-font-size)">{current?.label ?? "Aa"}</span>} />
      <ToolbarSeparator />
      <Toolbar.Group aria-label="Text style" className="flex items-center gap-(--editor-toolbar-gap)">
        <MarkButtons marks={marks} />
        {onLink && <LinkButton onLink={onLink} />}
        <EquationButton />
        <ColorMenu palette={palette} className={toolbarButton} partProps={partProps} />
        <ClearFormattingButton />
      </Toolbar.Group>
      <ToolbarSeparator />
      <Toolbar.Group aria-label="Blocks" className="flex items-center gap-(--editor-toolbar-gap)">
        <QuoteButton />
        <CodeBlockButton />
        <BlockMenu
          label="List"
          ids={listTypes}
          trigger={(current) => (current?.icon ? <current.icon className={icon} /> : <EditorIcons.bulletList className={icon} />)}
        />
      </Toolbar.Group>
      {(onComment || actions) && (
        <>
          <ToolbarSeparator />
          <Toolbar.Group aria-label="Actions" className="flex items-center gap-(--editor-toolbar-gap)">
            {onComment && <CommentButton onComment={onComment} />}
            {actions}
          </Toolbar.Group>
        </>
      )}
    </>
  );
}

/** Quote, on and off (`toggleBlockquote`). Shown when the schema has quotes. */
export function QuoteButton({ label = "Quote" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.blockquote);
  const quoted = useEditorState((state) => isActive(state, "blockquote"));
  if (!has) return null;
  return (
    <Hint label={label} command={toggleBlockquote}>
      <Toolbar.Button aria-label={label} className={toolbarButton} active={quoted} command={toggleBlockquote}>
        <EditorIcons.quote className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/** Code block, on and off; its tooltip names `setCodeBlock`'s keys. Shown when the schema has code blocks. */
export function CodeBlockButton({ label = "Code block" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.code_block);
  if (!has) return null;
  return (
    <Hint label={label} command={setCodeBlock}>
      <Toolbar.Block node="code_block" aria-label={label} className={toolbarButton}>
        <EditorIcons.codeBlock className={icon} />
      </Toolbar.Block>
    </Hint>
  );
}

/** Highlight, on and off (`toggleHighlight`: the color picked last, or yellow). Shown when the schema has colors. */
export function HighlightButton({ label = "Highlight" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.marks.color);
  if (!has) return null;
  return (
    <Hint label={label} command={toggleHighlight}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={toggleHighlight}>
        <EditorIcons.highlight className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/**
 * A toolbar button that opens a menu of more, "…" by default: what doesn't fit in the row, as
 * `MarkItem`s and `BlockItem`s. A pick runs, and focus goes back to the text.
 */
export function ToolbarMenu({ label = "More", trigger, children }: { label?: string | undefined; trigger?: ReactNode | undefined; children: ReactNode }) {
  const partProps = useContext(BubblePart);
  const focus = useMenuFocus({ escapeTo: "text" });
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <Hint label={label}>
        <EditorMenuTrigger aria-label={label} className={toolbarButton}>
          {trigger ?? <EditorIcons.more className={icon} />}
        </EditorMenuTrigger>
      </Hint>
      <EditorMenuContent
        {...partProps}
        data-slot="toolbar-menu"
        data-menu="toolbar"
        aria-label={label}
        className="w-[var(--editor-toolbar-menu-width,auto)] min-w-[var(--editor-toolbar-menu-min-width,11rem)]"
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
export function MarkItem({ mark }: { mark: string }) {
  const view = useEditorView();
  const [type] = useMarks([mark]);
  if (!type) return null;
  return (
    <EditorMenuItem
      closeOnClick
      command={type.command}
      icon={<type.icon className="size-4" />}
      onClick={() => view && type.command(view.state, view.dispatch, view)}
    >
      {type.label}
    </EditorMenuItem>
  );
}

/** A block type as a `ToolbarMenu` item, by id: turning the selection into one, or inserting it. Shown when the editor has it. */
export function BlockItem({ id, label }: { id: string; label?: string | undefined }) {
  const view = useEditorView();
  const ids = useMemo(() => [id], [id]);
  const [choice] = useBlockChoices({ ids });
  const command = commandOf(choice);
  if (!choice || !command) return null;
  return (
    <EditorMenuItem closeOnClick icon={choice.icon && <choice.icon className="size-4" />} onClick={() => view && command(view.state, view.dispatch, view)}>
      {label ?? choice.label}
    </EditorMenuItem>
  );
}

/** Clear formatting: the styles off the selection, its links kept (`clearFormatting`). */
export function ClearFormattingButton({ label = "Clear formatting" }: { label?: string | undefined }) {
  return (
    <Hint label={label}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={clearFormatting}>
        <EditorIcons.clearFormatting className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/** The selection as an inline equation, its text the TeX. Shown when the schema has equations. */
export function EquationButton({ label = "Equation" }: { label?: string | undefined }) {
  const has = useEditorState((state) => !!state.schema.nodes.math_inline);
  if (!has) return null;
  return (
    <Hint label={label} command={insertMathInline}>
      <Toolbar.Button aria-label={label} className={toolbarButton} command={insertMathInline}>
        <EditorIcons.mathInline className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}

/** Comment: runs `onComment` for the selection, in the comment mode too. */
function CommentButton({ onComment }: { onComment: (view: EditorView) => void }) {
  const view = useEditorView();
  const selected = useEditorState((state) => !state.selection.empty);
  return (
    <Hint label="Comment" command={commentOnSelection}>
      <Toolbar.Button
        aria-label="Comment"
        className={toolbarButton}
        // The host's callback is what it does, so it isn't judged as an edit the comment mode refuses.
        disabled={!selected}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The host's composer may take focus, so the text doesn't take it back.
          e.preventDefault();
          if (view) onComment(view);
        }}
      >
        <EditorIcons.comment className={icon} />
      </Toolbar.Button>
    </Hint>
  );
}
