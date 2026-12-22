"use client";

import { Find, useFind } from "@editor-components/find/react";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { useEditorView, useIsomorphicLayoutEffect, usePhrase } from "@editor-components/react";
import { closeBubbleMenu } from "@editor-components/toolbar";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { type EditorIcon, EditorIcons } from "@/components/ui/editor-icons";
import { InputGroup, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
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

/** An icon button over your ghost `Button`, sized and colored by the --editor-toolbar-* tokens. */
const iconButton =
  "size-(--editor-toolbar-button-size) flex-none rounded-(--editor-toolbar-button-radius) border-0 p-0 text-editor-toolbar-foreground hover:bg-editor-toolbar-hover hover:text-editor-toolbar-foreground dark:hover:bg-editor-toolbar-hover disabled:opacity-40 disabled:hover:bg-transparent";

/** A word button, Replace and All, over your ghost `Button`. */
const textButton =
  "h-(--editor-toolbar-button-size) flex-none gap-0 rounded-(--editor-toolbar-button-radius) border-0 px-2 font-(--editor-toolbar-font-weight) text-editor-toolbar-foreground text-sm hover:bg-editor-toolbar-hover hover:text-editor-toolbar-foreground dark:hover:bg-editor-toolbar-hover disabled:opacity-40 disabled:hover:bg-transparent";

/** A field over your `InputGroup`, in the menu's border and the toolbar's height. */
const field =
  "h-(--editor-toolbar-button-size) w-auto min-w-0 flex-1 rounded-(--editor-menu-item-radius) border-editor-menu-border dark:bg-transparent focus-within:border-editor-accent";

/** The text in a field, over your `InputGroupInput`. */
const input = "h-full px-2 py-0 text-base placeholder:text-editor-menu-muted sm:text-sm md:text-sm [&::-webkit-search-cancel-button]:hidden";

/** How far the bar sits in from the frame's top right corner: --editor-find-inset, 8px by default. */
function insetOf(element: Element) {
  const inset = Number.parseFloat(getComputedStyle(element).getPropertyValue("--editor-find-inset"));
  return Number.isNaN(inset) ? 8 : inset;
}

/**
 * Find and replace in `EditorPopoverContent` at the top right of the frame the text scrolls in, open
 * while find is (⌘F), where it stays as ⌘G steps through the matches, each brought into view below
 * it. It stays open while you click in the text, and Escape closes it. Needs `find()`; put
 * `findHighlights` on `Editor.Content` to see the matches. Styled by the --editor-menu-*,
 * --editor-toolbar-* and --editor-find-inset tokens.
 */
export type FindBarProps = EditorPopoverContentProps & {
  /** Whether it offers Replace and Replace all. Default true. */
  replace?: boolean | undefined;
};

export function FindBar({ replace = true, className, ...props }: FindBarProps) {
  const find = useFind();
  const { anchor } = find;
  const { corner, frame, inset } = useFrameCorner(anchor);
  useQuietToolbar(find);
  const [popup, setPopup] = useState<HTMLElement | null>(null);
  useMatchesBelow(find.open ? popup : null, anchor);
  const say = usePhrase();
  return (
    <Popover
      open={find.open}
      onOpenChange={(next, { reason }) => {
        // Clicks in the text leave it open; Escape, handled by Find.Root, closes it.
        if (!next && reason === "escape-key") find.close();
      }}
    >
      <EditorPopoverContent
        data-slot="find-bar"
        ref={setPopup}
        anchor={corner}
        side="bottom"
        align="end"
        sideOffset={0}
        collisionBoundary={frame}
        collisionPadding={inset}
        sticky
        aria-label={say("Find and replace")}
        initialFocus={false}
        finalFocus={false}
        className={cn(
          "block w-[min(var(--available-width),24rem)] origin-(--transform-origin) gap-0 p-0 text-[length:inherit] outline-none",
          "rounded-(--editor-menu-radius) border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-(--editor-menu-shadow) ring-0",
          "animate-none! transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        <Find.Root value={find} className="flex flex-col gap-1 py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline)">
          <FindRow />
          {replace && <ReplaceRow />}
        </Find.Root>
      </EditorPopoverContent>
    </Popover>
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
  const say = usePhrase();
  return (
    <div data-slot="find-bar-row" className="flex items-center gap-1">
      <InputGroup className={cn(field, "has-[[data-invalid]]:border-destructive")}>
        <Find.Input render={<InputGroupInput />} className={input} />
        {OPTIONS.map(({ option, label, icon: Icon }) => (
          <Find.Toggle
            key={option}
            option={option}
            title={say(label)}
            render={<InputGroupButton size="icon-xs" />}
            className="rounded-(--editor-toolbar-button-radius) text-editor-menu-muted hover:bg-editor-toolbar-hover hover:text-editor-menu-muted dark:hover:bg-editor-toolbar-hover data-pressed:bg-editor-menu-highlight data-pressed:text-editor-toolbar-active data-pressed:hover:text-editor-toolbar-active"
          >
            <Icon aria-hidden className="size-(--editor-toolbar-icon-size)" />
          </Find.Toggle>
        ))}
      </InputGroup>
      <Find.Count className="min-w-16 flex-none text-center text-editor-menu-muted text-xs tabular-nums data-empty:text-destructive/80" />
      <Find.Previous title={`${say("Previous match")} ⇧⌘G`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.chevronUp aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Previous>
      <Find.Next title={`${say("Next match")} ⌘G`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.chevronDown aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Next>
      <Find.Close title={`${say("Close")} Esc`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.close aria-hidden className="size-(--editor-toolbar-icon-size)" />
      </Find.Close>
    </div>
  );
}

/** The replace field, Replace and Replace all. */
function ReplaceRow() {
  const say = usePhrase();
  return (
    <div data-slot="find-bar-row" className="flex items-center gap-1">
      <InputGroup className={field}>
        <Find.ReplaceInput render={<InputGroupInput />} className={input} />
      </InputGroup>
      <Find.Replace render={<Button variant="ghost" />} className={textButton}>
        {say("Replace")}
      </Find.Replace>
      <Find.ReplaceAll render={<Button variant="ghost" />} className={textButton}>
        {say("All")}
      </Find.ReplaceAll>
    </div>
  );
}
