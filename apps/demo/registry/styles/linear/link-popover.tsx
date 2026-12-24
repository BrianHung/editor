// linear's copy of registry/link-popover.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { linkPopover, linkPopoverOf } from "@editor-components/link-popover";
import { LinkPopover as Parts, type UseLinkPopover, useLinkPopover } from "@editor-components/link-popover/react";
import type { EditorState } from "prosemirror-state";
import { isComposingKey, keepFocus, useEditorState, useExtension, usePhrase } from "@editor-components/react";
import { useLatest } from "@editor-components/react/utils";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ReactNode, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { Input } from "@/components/ui/input";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { menuItem } from "@/registry/styles/linear/editor-menu";
import { cn } from "@/lib/utils";

/** The address field over your `Input`. */
const field =
  "h-7 min-w-0 flex-1 border-0 bg-transparent px-1.5 py-0 text-base focus:shadow-none focus-visible:ring-0 aria-invalid:ring-0 data-invalid:text-destructive sm:text-sm md:text-sm dark:bg-transparent placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] rounded-[9999px] cn-link-popover-field";

/** An icon button over your ghost `Button`, in the toolbar's size and the menu's muted color. */
const button =
  "group size-7 flex-none border-0 p-0 transition-[color,background-color,box-shadow] motion-reduce:transition-none hover:text-popover-foreground disabled:opacity-40 rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] duration-0 hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] cn-link-popover";

const followsCursor = linkPopover();
const editOnly = linkPopover({ atCursor: false });

/** The link popover's field, for the selection: a toolbar's Link button (`onLink={openLink}`). */
export const openLink = (view: EditorView) => linkPopover.openEditor(view.state, view.dispatch, view);

/** A page or site offered under the field while editing: a title, where it goes, and a line under it. */
export interface LinkSuggestion {
  title: string;
  href: string;
  description?: string | undefined;
  icon?: ReactNode | undefined;
}

/**
 * The link at the cursor, in `EditorPopoverContent` under it. With the cursor resting in a link it shows
 * where the link goes, with Copy, Edit and Remove; focus stays in the text, and Tab moves it in.
 * ⌘K, or Edit, shows a field for the href: Enter saves it, Escape goes back to the text. Styled by
 * shadcn's popover colors. Needs link; adds linkPopover while mounted.
 *
 * Given `suggestions`, the field has a list under it ("Recents", a heading until a search), narrowed by the typed title, and an
 * address typed in last ("Link to web page"): the arrows move its highlight, from the first row, and
 * Enter or a click links to the highlighted one.
 */
export function LinkPopover({ atCursor = true, className, ...props }: LinkPopoverProps) {
  useExtension(atCursor ? followsCursor : editOnly);
  const ready = useEditorState((state) => linkPopoverOf(state) !== null);
  // One part edits a link at a time: while a toolbar holds the field, the popover and its focus watch go.
  const inToolbar = useEditorState(editsInToolbar);
  return ready && !inToolbar ? <Popup data-slot="link-popover" className={className} {...props} /> : null;
}

const holdsLinkField = linkPopover.editorHost.of("toolbar");
const editsInToolbar = (state: EditorState) => linkPopover.editorOf(state) === "toolbar";

/** Props for `ToolbarLinkField`. */
export interface ToolbarLinkFieldProps extends Omit<ComponentProps<"div">, "children"> {
  /** The toolbar's buttons, shown while no link is being edited. */
  children: ReactNode;
  /** The field while it is empty. Default "Paste or type a link". */
  placeholder?: string | undefined;
  /** The back button's name for screen readers. Default "Back". */
  backLabel?: string | undefined;
}

/**
 * The selection toolbar turned into the link's field (`linkPopover.editorHost`): wrap the toolbar's buttons
 * in it, and its Link button (`LinkButton`, ⌘K) swaps them for back, the address and Remove, rather
 * than opening the popover. Enter links the text, Escape or back returns to the buttons. In shadcn's popover colors.
 */
export function ToolbarLinkField({ children, ...props }: ToolbarLinkFieldProps) {
  useExtension(holdsLinkField);
  const editing = useEditorState(editsInToolbar);
  return editing ? <InlineLinkField {...props} /> : children;
}

function InlineLinkField({ placeholder, backLabel, className, ...props }: Omit<ToolbarLinkFieldProps, "children">) {
  const link = useLinkPopover();
  const say = usePhrase();
  return (
    <Parts.Root value={link}>
      <div
        {...link.popupProps}
        data-slot="link-popover-field"
        role="group"
        aria-label={say("Link")}
        className={cn("flex w-[min(22rem,var(--available-width))] items-center gap-1", className)}
        {...props}
      >
        <Button variant="ghost" aria-label={backLabel ?? say("Back")} className={button} onMouseDown={keepFocus()} onClick={() => link.close()}>
          <EditorIcons.chevronLeft aria-hidden className="cn-link-popover-inline-link-field-icon size-4" />
        </Button>
        <Parts.Input render={<Input />} className={field} placeholder={placeholder} />
        <Parts.Remove render={<Button variant="ghost" />} className={button}>
          <EditorIcons.trash aria-hidden className="cn-link-popover-inline-link-field-icon-icon-size size-4" />
        </Parts.Remove>
      </div>
    </Parts.Root>
  );
}

export interface LinkPopoverProps extends Omit<EditorPopoverContentProps, "children"> {
  /**
   * Whether it shows the link a cursor rests in. Default true; false opens it only to edit (⌘K, or
   * Edit on the card), leaving a link's card to `LinkPreview`: a cursor in a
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

function Popup({ className, suggestions, suggestionsLabel, searchPlaceholder, ...props }: Omit<LinkPopoverProps, "atCursor">) {
  const link = useLinkPopover();
  const say = usePhrase();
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
        <EditorPopoverContent
          anchor={link.anchor}
          side="bottom"
          // Under the link's start edge; the gap is the popup's margin, 6px.
          align="start"
          sideOffset={0}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          {...link.popupProps}
          aria-label={say(link.editing ? "Edit link" : "Link")}
          initialFocus={false}
          finalFocus={false}
          className={cn(
            "cn-link-popover-editor-popover-content data-[side=bottom]:mt-1.5 data-[side=top]:mb-1.5",
            "flex w-[min(var(--available-width),22rem)] origin-(--transform-origin) flex-row items-center gap-1 outline-none dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] cn-link-popover-editor-popover-content-popover-width",
            "border bg-popover p-1 text-popover-foreground text-sm ring-0 rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)] cn-link-popover-editor-popover-content-menu-radius",
            "data-open:animate-none data-closed:animate-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            link.editing && suggestions && "p-0",
            className,
          )}
          {...props}
        >
          {link.editing ? (
            suggestions ? (
              <EditWithSuggestions
                link={link}
                suggestions={suggestions}
                label={suggestionsLabel ?? say("Recents")}
                placeholder={searchPlaceholder ?? say("Paste link or search pages")}
              />
            ) : (
              <>
                <Parts.Input render={<Input />} className={field} />
                <EditorIcons.enter aria-hidden className="me-1.5 size-3.5 flex-none text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-link-popover-popup-icon" />
              </>
            )
          ) : (
            <>
              <EditorIcons.open aria-hidden className="ms-1.5 size-3.5 flex-none text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-link-popover-popup-icon-menu-muted" />
              <Parts.Open className="min-w-0 flex-1 truncate px-1 py-1 underline-offset-2 outline-none hover:underline focus-visible:editor-focus-ring rounded-[9999px] text-[color:light-dark(lch(52.418_61.103_288.421),_lch(80_80_288.43))] cn-link-popover-open" />
              <Parts.Copy render={<Button variant="ghost" />} className={button}>
                <EditorIcons.copy aria-hidden className="cn-link-popover-popup-icon-icon-size size-4 group-data-copied:hidden" />
                <EditorIcons.check aria-hidden className="cn-link-popover-popup-icon-2 hidden size-4 group-data-copied:block" />
              </Parts.Copy>
              <Parts.Edit render={<Button variant="ghost" />} className={button}>
                <EditorIcons.edit aria-hidden className="cn-link-popover-popup-icon-3 size-4" />
              </Parts.Edit>
              <Parts.Remove render={<Button variant="ghost" />} className={button}>
                <EditorIcons.unlink aria-hidden className="cn-link-popover-popup-icon-4 size-4" />
              </Parts.Remove>
            </>
          )}
        </EditorPopoverContent>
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
      // Only a pointer that moves highlights: the list narrowing under a still one fires a move with none.
      onMouseMove={(e) => (e.movementX || e.movementY) && onHighlight()}
      onClick={onPick}
      data-slot="link-popover-suggestion"
      className={cn(menuItem, "min-h-7 gap-2.25 pr-2 pl-2.25")}
    >
      <span aria-hidden className="flex size-4.5 flex-none items-center justify-center text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-link-popover-suggestion-row">
        {"web" in s ? <EditorIcons.open className="size-4" /> : (s.icon ?? <EditorIcons.page className="size-4" />)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm">{s.title}</span>
        {s.description && (
          <span className="truncate text-xs leading-4.25 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-link-popover-suggestion-row-menu-muted">{s.description}</span>
        )}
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
  const say = usePhrase();
  const query = link.href.trim().toLowerCase();
  // An address typed in is offered last, after the pages it might name.
  const typed = link.href.trim();
  const shown = useMemo(
    (): Suggested[] => [
      ...suggestions.filter((s) => !query || s.title.toLowerCase().includes(query)),
      ...(isAddress(typed) ? [{ title: typed, href: typed, description: say("Link to web page"), web: true } satisfies Suggested] : []),
    ],
    [suggestions, query, typed, say],
  );
  // The row highlighted, with the query it was highlighted under: a new query highlights the first row again.
  const [picked, setPicked] = useState({ query, index: 0 });
  const active = picked.query === query ? picked.index : 0;
  const highlight = (index: number) => setPicked({ query, index });
  const latest = useLatest({ shown, active });
  const highlighted = shown[Math.min(active, shown.length - 1)];
  return (
    <div data-slot="link-popover-suggestions" className="flex min-w-0 flex-1 flex-col">
      <div className={cn("cn-link-popover-edit-with-suggestions flex items-center gap-1 p-1", shown.length > 0 && "pb-2")}>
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
          {/* A heading over the suggestions until a search narrows them. */}
          {!query && (
            <div
              aria-hidden
              className="mx-2 mt-1.5 mb-2 font-medium text-xs leading-[1.2] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-link-popover-edit-with-suggestions-label-color"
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
