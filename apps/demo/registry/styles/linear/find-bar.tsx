// linear's copy of registry/find-bar.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { Find, useFind } from "@editor-components/find/react";
import { useEditorView, usePhrase } from "@editor-components/react";
import { useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import { bubbleMenu } from "@editor-components/toolbar";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { EditorMenu, EditorMenuCheckboxItem, EditorMenuContent, EditorMenuTrigger } from "@/registry/styles/linear/editor-menu";
import { type EditorIcon, EditorIcons } from "@/lib/editor-icons";
import { InputGroup, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** The nearest element above `el` that scrolls vertically, or null when only the page does. */
function scrollerOf(el: Element): HTMLElement | null {
  const win = el.ownerDocument.defaultView;
  for (let at = el.parentElement; win && at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = win.getComputedStyle(at);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return at;
  }
  return null;
}

/**
 * Marks for the matches in the text: put it on `Editor.Content`. Every match gets a tint of the
 * accent; the current one a stronger tint and an outline.
 */
export const findHighlights = cn(
  "cn-find-bar-highlights [&_.ProseMirror-search-match]:rounded-xs [&_.ProseMirror-search-match]:bg-primary/15",
  "cn-find-bar-highlights-accent [&_.ProseMirror-active-search-match]:rounded-xs [&_.ProseMirror-active-search-match]:bg-primary/25",
  "cn-find-bar-highlights-2 [&_.ProseMirror-active-search-match]:outline-1 [&_.ProseMirror-active-search-match]:outline-primary/60",
);

const OPTIONS: { option: "caseSensitive" | "wholeWord" | "regexp"; label: string; icon: EditorIcon }[] = [
  { option: "caseSensitive", label: "Match case", icon: EditorIcons.matchCase },
  { option: "wholeWord", label: "Match whole word", icon: EditorIcons.wholeWord },
  { option: "regexp", label: "Use regular expression", icon: EditorIcons.regex },
];

/** An icon button over your ghost `Button`, 28px square. */
const iconButton =
  "size-7 flex-none border-0 p-0 disabled:opacity-40 disabled:hover:bg-transparent rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] cn-find-bar-icon";

/** A word button, Replace and All, over your ghost `Button`. */
const textButton =
  "h-7 flex-none gap-0 border-0 px-2 text-sm disabled:opacity-40 disabled:hover:bg-transparent rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] cn-find-bar-text";

/** A field over your `InputGroup`, in the menu's border and the toolbar's height. */
const field = "h-7 w-auto min-w-0 flex-1 dark:bg-transparent focus-within:border-primary rounded-[6px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[4px] cn-find-bar-field";

/** The text in a field, over your `InputGroupInput`. */
const input = "h-full px-2 py-0 text-base sm:text-sm md:text-sm [&::-webkit-search-cancel-button]:hidden placeholder:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-find-bar-input";

/**
 * Find and replace in `EditorPopoverContent` at the top right of the frame the text scrolls in, open
 * while find is (⌘F), where it stays as ⌘G steps through the matches, each brought into view below
 * it. It stays open while you click in the text, and Escape closes it. Needs `find()`; put
 * `findHighlights` on `Editor.Content` to see the matches. In shadcn's popover colors,
 * 8px in from the frame's corner.
 */
export type FindBarProps = EditorPopoverContentProps & {
  /** Whether it offers Replace and Replace all. Default true. */
  replace?: boolean | undefined;
};

export function FindBar({ replace = true, className, ...props }: FindBarProps) {
  const find = useFind();
  const { anchor } = find;
  const { corner, frame } = useFrameCorner(anchor);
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
        collisionPadding={0}
        sticky
        aria-label={say("Find and replace")}
        initialFocus={false}
        finalFocus={false}
        className={cn(
          // 8px in from the corner and the frame's sides: the popup's margins, which its positioner wraps.
          "mx-2 mt-2 block w-[min(calc(var(--available-width)-(--spacing(4))),24rem)] origin-(--transform-origin) gap-0 p-0 text-[length:inherit] outline-none",
          "border bg-popover text-popover-foreground ring-0 rounded-[10px] border-[light-dark(lch(91.9_0_282),_lch(29.39_1.93_272))] shadow-[0_6px_18px_lch(0_0_0_/_0.02),_0_3px_9px_lch(0_0_0_/_0.04),_0_1px_1px_lch(0_0_0_/_0.04)]",
          "data-open:animate-none data-closed:animate-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 dark:shadow-[0_3px_8px_lch(0_0_0_/_0.125),_0_2px_5px_lch(0_0_0_/_0.125),_0_1px_1px_lch(0_0_0_/_0.125)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px]",
          className,
        )}
        {...props}
      >
        <Find.Root value={find} className="cn-find-bar-root flex flex-col gap-1 py-1 px-1">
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
 * header, its scrollbar included), whatever the length or width of the page
 * in it; with only the window scrolling, the editor's, kept in view while the top of a long page is
 * scrolled away. The bar's own margins keep it in from that corner and inside the frame.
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
        const top = frame ? Math.max(frame.top, 0) : Math.min(Math.max(box.top, 0), box.bottom);
        return new DOMRect((frame ?? box).right, top, 0, 0);
      },
      contextElement: anchor?.contextElement,
    }),
    [anchor],
  );
  // It stays inside that frame, however narrow a phone makes it.
  const frame = useMemo((): Element | "clipping-ancestors" => {
    const text = anchor?.contextElement;
    return (text && scrollerOf(text)) || "clipping-ancestors";
  }, [anchor]);
  return { corner, frame };
}

/**
 * Find selects its match, as ⌘G steps, and leaves it selected as it closes; that's not a selection of
 * the person's, so a toolbar over the selection stays away until they make one, and shows none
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
      if (!view.isDestroyed && selection.from === from && selection.to === to) bubbleMenu.close(view.state, view.dispatch);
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

/**
 * The options behind one quiet button in the field: match case, whole word, regular
 * expression, each a checkbox row. The button is filled (`data-active`) while any is on.
 */
function FindQuery() {
  const find = useFind();
  const say = usePhrase();
  const on = OPTIONS.filter(({ option }) => find.options[option]);
  return (
    <EditorMenu>
      <EditorMenuTrigger
        render={<InputGroupButton size="icon-xs" />}
        title={say("Options")}
        aria-label={on.length ? `${say("Options")}: ${on.map(({ label }) => say(label)).join(", ")}` : say("Options")}
        data-active={on.length ? "" : undefined}
        className="data-active:text-accent-foreground rounded-[9999px] text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] hover:text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] dark:hover:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-active:bg-[light-dark(lch(95_0_282),_lch(20.82_1.3_272))] data-popup-open:bg-[light-dark(lch(93_0_282),_lch(15.42_1.75_272))] data-pressed:text-[color:light-dark(lch(9.794_0_282),_lch(91.178_1.425_272))] data-pressed:hover:text-[color:light-dark(lch(9.794_0_282),_lch(91.178_1.425_272))] cn-find-bar-toggle"
      >
        <EditorIcons.findOptions aria-hidden className="cn-find-bar-icon-icon-size size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" aria-label={say("Options")}>
        {OPTIONS.map(({ option, label, icon: Icon }) => (
          <EditorMenuCheckboxItem
            key={option}
            checked={find.options[option]}
            onCheckedChange={(next) => find.setOption(option, next)}
            closeOnClick={false}
            icon={<Icon aria-hidden />}
          >
            {say(label)}
          </EditorMenuCheckboxItem>
        ))}
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** The find field with its options, the count, and the previous, next and close buttons. */
function FindRow() {
  const say = usePhrase();
  return (
    <div data-slot="find-bar-row" className="flex items-center gap-1">
      <InputGroup className={cn(field, "has-[[data-invalid]]:border-destructive")}>
        <Find.Input render={<InputGroupInput />} className={input} />
        <FindQuery />
      </InputGroup>
      <Find.Count className="min-w-16 flex-none text-center text-xs tabular-nums data-empty:text-destructive/80 text-[light-dark(lch(40_1_282),_lch(64.714_1.425_272))] cn-find-bar-count" />
      <Find.Previous title={`${say("Previous match")} ⇧⌘G`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.chevronUp aria-hidden className="cn-find-bar-row-icon size-4" />
      </Find.Previous>
      <Find.Next title={`${say("Next match")} ⌘G`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.chevronDown aria-hidden className="cn-find-bar-row-icon-icon-size size-4" />
      </Find.Next>
      <Find.Close title={`${say("Close")} Esc`} render={<Button variant="ghost" />} className={iconButton}>
        <EditorIcons.close aria-hidden className="cn-find-bar-row-icon-2 size-4" />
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
