"use client";

import { Popover } from "@base-ui/react/popover";
import { Find, useFind } from "@editor-components/find/react";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { useEditorView, useIsomorphicLayoutEffect, usePortalContainer } from "@editor-components/react";
import { closeBubbleMenu } from "@editor-components/toolbar";
import { useMemo, useState } from "react";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/**
 * Marks for the matches in the text: put it on `Editor.Content`. Every match gets a tint of the
 * accent; the current one a stronger tint and an outline.
 */
export const findHighlights = cn(
  "[&_.ProseMirror-search-match]:rounded-[2px] [&_.ProseMirror-search-match]:bg-editor-accent/20",
  "[&_.ProseMirror-active-search-match]:rounded-[2px] [&_.ProseMirror-active-search-match]:bg-editor-accent/40",
  "[&_.ProseMirror-active-search-match]:outline-2 [&_.ProseMirror-active-search-match]:outline-editor-accent",
);

const OPTIONS: { option: "caseSensitive" | "wholeWord" | "regex"; label: string; icon: EditorIcon }[] = [
  { option: "caseSensitive", label: "Match case", icon: EditorIcons.matchCase },
  { option: "wholeWord", label: "Match whole word", icon: EditorIcons.wholeWord },
  { option: "regex", label: "Use regular expression", icon: EditorIcons.regex },
];

const button =
  "inline-flex size-(--editor-toolbar-button-size) flex-none items-center justify-center rounded-editor-toolbar-button text-editor-toolbar-foreground outline-none hover:bg-editor-toolbar-hover focus-visible:editor-focus-ring data-disabled:opacity-40 data-disabled:hover:bg-transparent";

const field =
  "flex h-(--editor-toolbar-button-size) min-w-0 flex-1 items-center rounded-editor-menu-item border border-editor-menu-border bg-transparent focus-within:border-editor-accent";

const input =
  "h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-editor-menu-muted sm:text-sm [&::-webkit-search-cancel-button]:hidden";

const text =
  "inline-flex h-(--editor-toolbar-button-size) flex-none items-center rounded-editor-toolbar-button px-2 text-editor-toolbar-foreground text-sm outline-none hover:bg-editor-toolbar-hover focus-visible:editor-focus-ring data-disabled:opacity-40 data-disabled:hover:bg-transparent";

/** How far the bar sits in from the frame's top right corner: --editor-find-inset, 8px by default. */
function insetOf(element: Element) {
  const inset = Number.parseFloat(getComputedStyle(element).getPropertyValue("--editor-find-inset"));
  return Number.isNaN(inset) ? 8 : inset;
}

/**
 * Find and replace in a Base UI popover at the top right of the frame the text scrolls in, open
 * while find is (⌘F), where it stays as ⌘G steps through the matches, each brought into view below
 * it. It stays open while you click in the text, and Escape closes it. Needs `defineFind()`; put
 * `findHighlights` on `Editor.Content` to see the matches. Styled by the --editor-menu-*,
 * --editor-toolbar-* and --editor-find-inset tokens.
 */
export interface FindBarProps {
  /** Whether it offers Replace and Replace all. Default true. */
  replace?: boolean | undefined;
  className?: string | undefined;
}

export function FindBar({ replace = true, className }: FindBarProps) {
  const find = useFind();
  const container = usePortalContainer();
  const { anchor } = find;
  const { corner, frame, inset } = useFrameCorner(anchor);
  useQuietToolbar(find);
  const [popup, setPopup] = useState<HTMLElement | null>(null);
  useMatchesBelow(find.open ? popup : null, anchor);
  return (
    <Popover.Root
      open={find.open}
      onOpenChange={(next, { reason }) => {
        // Clicks in the text leave it open; Escape, handled by Find.Root, closes it.
        if (!next && reason === "escape-key") find.close();
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={corner} side="bottom" align="end" collisionBoundary={frame} collisionPadding={inset} sticky className="z-50">
          <Popover.Popup
            ref={setPopup}
            aria-label="Find and replace"
            initialFocus={false}
            finalFocus={false}
            className={cn(
              "w-[min(var(--available-width),24rem)] origin-(--transform-origin) outline-none",
              "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
              "transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0",
              className,
            )}
          >
            <Find.Root value={find} className="flex flex-col gap-1 py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline)">
              <FindRow />
              {replace && <ReplaceRow />}
            </Find.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

type Anchor = ReturnType<typeof useFind>["anchor"];

/**
 * Where the bar goes: the top right corner of the frame that scrolls the text (a panel's, under its
 * header, its scrollbar included), as Notion places its bar, whatever the length or width of the page
 * in it; with only the window scrolling, the editor's, kept in view while the top of a long page is
 * scrolled away. In from it by the inset, and kept inside it, however narrow a phone makes it.
 */
function useFrameCorner(anchor: Anchor) {
  const corner = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const text = anchor?.contextElement;
        if (!anchor || !text) return new DOMRect();
        const scroller = scrollerOf(text);
        const box = anchor.getBoundingClientRect();
        const frame = scroller?.getBoundingClientRect();
        const inset = insetOf(text);
        const top = frame ? Math.max(frame.top, 0) : Math.min(Math.max(box.top, 0), box.bottom);
        return new DOMRect((frame ?? box).right - inset, top + inset, 0, 0);
      },
      contextElement: anchor?.contextElement,
    }),
    [anchor],
  );
  // It stays inside that frame, in from its sides by the inset, however narrow a phone makes it.
  const [frame, inset] = useMemo((): [Element | "clipping-ancestors", number] => {
    const text = anchor?.contextElement;
    return text ? [scrollerOf(text) ?? "clipping-ancestors", insetOf(text)] : ["clipping-ancestors", 8];
  }, [anchor]);
  return { corner, frame, inset };
}

/**
 * Find selects its match, as ⌘G steps, and leaves it selected as it closes; that's not a selection of
 * the person's, so a toolbar over the selection stays away until they make one, as Notion shows none
 * over its matches.
 */
function useQuietToolbar(find: ReturnType<typeof useFind>) {
  const view = useEditorView();
  const match = find.open ? find.matches[find.current] : undefined;
  const [from, to] = [match?.from, match?.to];
  // After React's commit, as a dispatch during it would flush a render inside this one and be lost,
  // and only while that match is still the selection, so it is the one the toolbar is put away for.
  useIsomorphicLayoutEffect(() => {
    if (!view || from === undefined) return;
    queueMicrotask(() => {
      const { selection } = view.state;
      if (!view.isDestroyed && selection.from === from && selection.to === to) closeBubbleMenu(view.state, view.dispatch);
    });
  }, [from, to, view]);
}

/**
 * While the bar is open, what scrolls the text keeps its height as scroll padding, so a match is
 * brought into view below the bar rather than under it.
 */
function useMatchesBelow(popup: HTMLElement | null, anchor: Anchor) {
  useIsomorphicLayoutEffect(() => {
    const scroller = popup && anchor?.contextElement && scrollerOf(anchor.contextElement);
    if (!popup || !scroller) return;
    const before = scroller.style.scrollPaddingTop;
    const fit = () => {
      scroller.style.scrollPaddingTop = `${popup.offsetHeight + 16}px`;
      scroller.querySelector(".ProseMirror-active-search-match")?.scrollIntoView({ block: "nearest" });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(popup);
    return () => {
      observer.disconnect();
      scroller.style.scrollPaddingTop = before;
    };
  }, [popup, anchor]);
}

/** The find field with its options, the count, and the previous, next and close buttons. */
function FindRow() {
  return (
    <div className="flex items-center gap-1">
      <div className={cn(field, "has-[[data-invalid]]:border-destructive")}>
        <Find.Input className={input} />
        {OPTIONS.map(({ option, label, icon: Icon }) => (
          <Find.Toggle
            key={option}
            option={option}
            title={label}
            className={cn(button, "size-6 text-editor-menu-muted data-selected:bg-editor-menu-highlight data-selected:text-editor-toolbar-active")}
          >
            <Icon aria-hidden className="size-(--editor-toolbar-icon-size)" />
          </Find.Toggle>
        ))}
      </div>
      <Find.Count className="min-w-16 flex-none text-center text-editor-menu-muted text-xs tabular-nums data-empty:text-destructive/80" />
      <Find.Previous title="Previous match ⇧⌘G" className={button}>
        <EditorIcons.chevronUp aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Previous>
      <Find.Next title="Next match ⌘G" className={button}>
        <EditorIcons.chevronDown aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Next>
      <Find.Close title="Close Esc" className={button}>
        <EditorIcons.close aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Close>
    </div>
  );
}

/** The replace field, Replace and Replace all. */
function ReplaceRow() {
  return (
    <div className="flex items-center gap-1">
      <div className={field}>
        <Find.ReplaceInput className={input} />
      </div>
      <Find.Replace className={text}>Replace</Find.Replace>
      <Find.ReplaceAll className={text}>All</Find.ReplaceAll>
    </div>
  );
}
