"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { isComposingKey } from "@editor-components/core";
import { defineLinkPopover, linkEditorHost, linkEditorOf, linkPopoverOf, openLinkEditor } from "@editor-components/link-popover";
import { LinkPopover as Parts, LinkPopoverLabels, type UseLinkPopover, useLinkPopover } from "@editor-components/link-popover/react";
import type { EditorState } from "prosemirror-state";
import { keepFocus, useEditorState, useEditorView, useExtension, useLatest, usePortalContainer } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { type ReactNode, useContext, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/components/ui/editor-icons";
import { Input } from "@/components/ui/input";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The address field over your `Input`, in the --editor-link-input-* tokens. */
const field =
  "h-7 min-w-0 flex-1 rounded-[var(--editor-link-input-radius,var(--editor-toolbar-button-radius))] border-0 bg-(--editor-link-input-background) px-1.5 py-0 text-base placeholder:text-editor-menu-muted focus:shadow-(--editor-link-input-focus-shadow) focus-visible:ring-0 aria-invalid:ring-0 data-invalid:text-destructive sm:text-sm md:text-sm dark:bg-(--editor-link-input-background)";

/** An icon button over your ghost `Button`, in the toolbar's size and the menu's muted color. */
const button =
  "group size-(--editor-toolbar-button-size) flex-none rounded-(--editor-toolbar-button-radius) border-0 p-0 text-editor-menu-muted transition-[color,background-color,box-shadow] duration-(--editor-toolbar-button-duration) motion-reduce:transition-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground disabled:opacity-40 dark:hover:bg-editor-toolbar-hover";

const linkPopover = defineLinkPopover();
const editOnly = defineLinkPopover({ atCursor: false });
const ALIGNS = ["start", "center", "end"] as const;

/** The link popover's field, for the selection: a toolbar's Link button (`onLink={openLink}`). */
export const openLink = (view: EditorView) => openLinkEditor(view.state, view.dispatch, view);

/** A page or site offered under the field while editing: a title, where it goes, and a line under it. */
export interface LinkSuggestion {
  title: string;
  href: string;
  description?: string | undefined;
  icon?: ReactNode | undefined;
}

/**
 * The link at the cursor, in a Base UI popover under it. With the cursor resting in a link it shows
 * where the link goes, with Copy, Edit and Remove; focus stays in the text, and Tab moves it in.
 * ⌘K, or Edit, shows a field for the href: Enter saves it, Escape goes back to the text. Styled by
 * the --editor-menu-* and --editor-link-* tokens. Needs defineLink; adds defineLinkPopover while mounted.
 *
 * Given `suggestions`, the field has a list under it ("Recents", a heading until a search), narrowed by the typed title, and an
 * address typed in last ("Link to web page"): the arrows move its highlight, from the first row, and
 * Enter or a click links to the highlighted one.
 */
export function LinkPopover({ atCursor = true, ...props }: LinkPopoverProps) {
  useExtension(atCursor ? linkPopover : editOnly);
  const ready = useEditorState((state) => linkPopoverOf(state) !== null);
  // One part edits a link at a time: while a toolbar holds the field, the popover and its focus watch go.
  const inToolbar = useEditorState(editsInToolbar);
  return ready && !inToolbar ? <Popup {...props} /> : null;
}

const holdsLinkField = linkEditorHost.of("toolbar");
const editsInToolbar = (state: EditorState) => linkEditorOf(state) === "toolbar";

/** Props for `ToolbarLinkField`. */
export interface ToolbarLinkFieldProps {
  /** The toolbar's buttons, shown while no link is being edited. */
  children: ReactNode;
  /** The field while it is empty. Default `LinkPopoverLabels`' `placeholder`. */
  placeholder?: string | undefined;
  /** The back button's name for screen readers. Default `"Back"`. */
  backLabel?: string | undefined;
}

/**
 * The selection toolbar turned into the link's field (`linkEditorHost`): wrap the toolbar's buttons
 * in it, and its Link button (`LinkButton`, ⌘K) swaps them for back, the address and Remove, rather
 * than opening the popover. Enter links the text, Escape or back returns to the buttons. Styled by the --editor-toolbar-* tokens.
 */
export function ToolbarLinkField({ children, placeholder, backLabel = "Back" }: ToolbarLinkFieldProps) {
  useExtension(holdsLinkField);
  const editing = useEditorState(editsInToolbar);
  return editing ? <InlineLinkField placeholder={placeholder} backLabel={backLabel} /> : children;
}

function InlineLinkField({ placeholder, backLabel }: Omit<ToolbarLinkFieldProps, "children">) {
  const link = useLinkPopover();
  const labels = useContext(LinkPopoverLabels);
  return (
    <Parts.Root value={link}>
      <div
        {...link.popupProps}
        data-slot="link-field"
        role="group"
        aria-label={labels.field ?? "Link"}
        className="flex w-[min(var(--editor-link-popover-width),var(--available-width))] items-center gap-1"
      >
        <Button variant="ghost" aria-label={backLabel} className={button} onMouseDown={keepFocus()} onClick={() => link.close()}>
          <EditorIcons.chevronLeft aria-hidden className="size-(--editor-toolbar-icon-size)" />
        </Button>
        <Parts.Input render={<Input />} className={field} placeholder={placeholder} />
        <Parts.Remove render={<Button variant="ghost" />} className={button}>
          <EditorIcons.trash aria-hidden className="size-(--editor-toolbar-icon-size)" />
        </Parts.Remove>
      </div>
    </Parts.Root>
  );
}

export interface LinkPopoverProps {
  className?: string | undefined;
  /**
   * Whether it shows the link a cursor rests in. Default true; false opens it only to edit (⌘K, or
   * Edit on the card), leaving a link's card to `LinkPreview`, as Notion's page does: a cursor in a
   * link opens nothing, and the keyboard reaches the link through ⌘K.
   */
  atCursor?: boolean | undefined;
  /** Pages offered under the field while it is empty or matches them; none when unset. */
  suggestions?: LinkSuggestion[] | undefined;
  /** The suggestions' heading. Default `"Recents"`. */
  suggestionsLabel?: string | undefined;
  /** The field while it is empty, with suggestions to search. Default `"Paste link or search pages"`. */
  searchPlaceholder?: string | undefined;
}

function Popup({ className, suggestions, suggestionsLabel = "Recents", searchPlaceholder = "Paste link or search pages" }: LinkPopoverProps) {
  const link = useLinkPopover();
  const container = usePortalContainer();
  const view = useEditorView();
  // Where it sits, from the style: under the link's start, or centred under it.
  const place = useMemo(() => {
    const read = (token: string) => (view?.dom ? getComputedStyle(view.dom).getPropertyValue(token).trim() : "");
    const align = read("--editor-link-popover-align");
    return {
      align: ALIGNS.find((a) => a === align) ?? "start",
      offset: Number.parseFloat(read("--editor-link-popover-offset")) || 6,
    };
  }, [view]);
  return (
    <Parts.Root value={link}>
      <Popover
        open={link.open}
        onOpenChange={(next, { reason }) => {
          // Escape gives the text its focus back. A click elsewhere is left to the selection and
          // focus it moves, which close the popover when they leave the link.
          if (!next && reason === "escape-key") link.close();
        }}
      >
        <PopoverPrimitive.Portal container={container}>
          <PopoverPrimitive.Positioner
            anchor={link.anchor}
            side="bottom"
            align={place.align}
            sideOffset={place.offset}
            collisionPadding={8}
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
            className="z-50"
          >
            <PopoverPrimitive.Popup
              {...link.popupProps}
              aria-label={link.mode === "edit" ? "Edit link" : "Link"}
              initialFocus={false}
              finalFocus={false}
              className={cn(
                "flex w-[min(var(--available-width),var(--editor-link-popover-width))] origin-(--transform-origin) items-center gap-1 outline-none",
                "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background p-[var(--editor-link-popover-padding,var(--editor-toolbar-padding,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline)))] text-editor-menu-foreground text-sm shadow-editor-menu",
                "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
                link.mode === "edit" && suggestions && "p-0",
                className,
              )}
            >
              {link.mode === "edit" ? (
                suggestions ? (
                  <EditWithSuggestions link={link} suggestions={suggestions} label={suggestionsLabel} placeholder={searchPlaceholder} />
                ) : (
                  <>
                    <Parts.Input render={<Input />} className={field} />
                    <EditorIcons.enter aria-hidden className="me-1.5 size-3.5 flex-none text-editor-menu-muted" />
                  </>
                )
              ) : (
                <>
                  <EditorIcons.open aria-hidden className="ms-1.5 size-3.5 flex-none text-editor-menu-muted" />
                  <Parts.Open className="min-w-0 flex-1 truncate rounded-editor-toolbar-button px-1 py-1 text-editor-link underline-offset-2 outline-none hover:underline focus-visible:editor-focus-ring" />
                  <Parts.Copy render={<Button variant="ghost" />} className={button}>
                    <EditorIcons.copy aria-hidden className="size-(--editor-toolbar-icon-size) group-data-copied:hidden" />
                    <EditorIcons.check aria-hidden className="hidden size-(--editor-toolbar-icon-size) group-data-copied:block" />
                  </Parts.Copy>
                  <Parts.Edit render={<Button variant="ghost" />} className={button}>
                    <EditorIcons.edit aria-hidden className="size-(--editor-toolbar-icon-size)" />
                  </Parts.Edit>
                  <Parts.Remove render={<Button variant="ghost" />} className={button}>
                    <EditorIcons.unlink aria-hidden className="size-(--editor-toolbar-icon-size)" />
                  </Parts.Remove>
                </>
              )}
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </Popover>
    </Parts.Root>
  );
}

/** Whether `text` reads as a web address rather than a page's title: one word with a dot, a colon or a slash. */
const isAddress = (text: string) => /^\S+$/.test(text) && /[.:/]/.test(text);

/** A suggestion, or the address typed in, offered as a web page. */
type Suggested = LinkSuggestion | { title: string; href: string; description: string; web: true };

/** One row of the suggestions: its icon, its title and its description. */
function SuggestionRow({
  id,
  suggestion: s,
  highlighted,
  onHighlight,
  onPick,
}: {
  id: string;
  suggestion: Suggested;
  highlighted: boolean;
  onHighlight: () => void;
  onPick: () => void;
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={highlighted}
      data-highlighted={highlighted ? "" : undefined}
      tabIndex={-1}
      onMouseDown={keepFocus()}
      onMouseMove={onHighlight}
      onClick={onPick}
      data-slot="link-suggestion"
      className="flex min-h-7 cursor-default items-center gap-[9px] rounded-(--editor-menu-item-radius) py-1 pr-2 pl-[9px] data-highlighted:bg-editor-menu-highlight"
    >
      <span aria-hidden className="flex size-[18px] flex-none items-center justify-center text-[var(--editor-link-suggestion-icon,var(--editor-menu-muted))]">
        {"web" in s ? <EditorIcons.open className="size-[18px]" /> : (s.icon ?? <EditorIcons.page className="size-[18px]" />)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] leading-5">{s.title}</span>
        {s.description && <span className="truncate text-[12px] text-editor-menu-muted leading-[17px]">{s.description}</span>}
      </span>
    </div>
  );
}

/**
 * The field over its suggestions: the popover's padding goes around the field alone, 8px over the
 * list, and the list keeps 4px to the popover's edges. Rows are 28px (45 with a description), 1px apart.
 */
function EditWithSuggestions({
  link,
  suggestions,
  label,
  placeholder,
}: {
  link: UseLinkPopover;
  suggestions: LinkSuggestion[];
  label: string;
  placeholder: string;
}) {
  const id = useId();
  const query = link.href.trim().toLowerCase();
  // An address typed in is offered last, as Notion's "Link to web page".
  const typed = link.href.trim();
  const shown = useMemo(
    (): Suggested[] => [
      ...suggestions.filter((s) => !query || s.title.toLowerCase().includes(query)),
      ...(isAddress(typed) ? [{ title: typed, href: typed, description: "Link to web page", web: true } satisfies Suggested] : []),
    ],
    [suggestions, query, typed],
  );
  // The row highlighted, with the query it was highlighted under: a new query highlights the first row again.
  const [picked, setPicked] = useState({ query, index: 0 });
  const active = picked.query === query ? picked.index : 0;
  const highlight = (index: number) => setPicked({ query, index });
  const latest = useLatest({ shown, active });
  const highlighted = shown[Math.min(active, shown.length - 1)];
  return (
    <div data-slot="link-suggestions" className="flex min-w-0 flex-1 flex-col">
      <div
        className={cn(
          "flex items-center gap-1 p-[var(--editor-link-popover-padding,var(--editor-toolbar-padding,var(--editor-menu-padding-block)_var(--editor-menu-padding-inline)))]",
          shown.length > 0 && "pb-2",
        )}
      >
        <Parts.Input
          render={<Input />}
          className={field}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown.length > 0}
          aria-controls={shown.length > 0 ? `${id}-list` : undefined}
          aria-activedescendant={highlighted ? `${id}-${shown.indexOf(highlighted)}` : undefined}
          enterHref={() => {
            const { shown, active } = latest.current;
            const row = shown[Math.min(active, shown.length - 1)];
            // The typed address goes as it was typed, through the field's own check.
            return row && !("web" in row) ? row.href : undefined;
          }}
          onKeyDown={(e) => {
            // An IME's arrows pick its candidates, not a suggestion.
            if (isComposingKey(e.nativeEvent)) return;
            const count = latest.current.shown.length;
            if (!count || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
            e.preventDefault();
            highlight((Math.min(active, count - 1) + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
          }}
        />
      </div>
      {shown.length > 0 && (
        <div className="p-1">
          {/* A heading over the suggestions until a search narrows them, as Notion's. */}
          {!query && (
            <div
              aria-hidden
              className="mx-2 mt-1.5 mb-2 font-medium text-[12px] leading-[1.2] text-[var(--editor-menu-group-label-color,var(--editor-menu-muted))]"
            >
              {label}
            </div>
          )}
          <div role="listbox" id={`${id}-list`} aria-label={label} className="flex flex-col gap-px">
            {shown.map((s, i) => (
              <SuggestionRow
                key={"web" in s ? "web" : s.href}
                id={`${id}-${i}`}
                suggestion={s}
                highlighted={s === highlighted}
                onHighlight={() => highlight(i)}
                onPick={() => link.submit("web" in s ? undefined : s.href)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
