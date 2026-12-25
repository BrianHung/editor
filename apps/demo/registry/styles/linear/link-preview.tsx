// linear's copy of registry/link-preview.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { PreviewCard } from "@base-ui/react/preview-card";
import type { LinkPreviewTarget } from "@editor-components/link-popover";
import { type UseLinkPreviewOptions, useLinkPreview } from "@editor-components/link-popover/react";
import type { VirtualAnchor } from "@editor-components/react";
import { useIsomorphicLayoutEffect, useLatest } from "@editor-components/react/utils";
import { type ComponentProps, type ReactNode, useEffect, useReducer, useRef, useState } from "react";
import { EditorPositioner } from "@/components/ui/editor-popover";
import { cn } from "@/lib/utils";

export type { LinkPreviewTarget };

/** `LinkPreview`'s props; the rest go to the card's popup. */
export interface LinkPreviewProps extends UseLinkPreviewOptions, Omit<ComponentProps<typeof PreviewCard.Popup>, "children"> {
  /**
   * What the card says for a link or mention: a page's title and first lines, a person's name and
   * role. Called once per link or mention, as soon as the pointer or the selection rests on it, so a lookup runs
   * during the delay. Return null for no card.
   */
  children: (target: LinkPreviewTarget) => ReactNode | Promise<ReactNode>;
  /** How long past the delay a card waits for a slow lookup before it opens with `fallback`, in ms. Default 1000. */
  maxWait?: number | undefined;
  /** Shown in a card whose lookup is still going after `maxWait`. */
  fallback?: ReactNode | undefined;
}

/** What `children` gave for a link or mention: ready, or a promise still settling. */
type Entry = { ready: true; value: ReactNode } | { ready: false; promise: Promise<ReactNode> };

const keyOf = (target: LinkPreviewTarget) => (target.kind === "link" ? `link:${target.href}` : `${target.mentionKind}:${target.id}`);

/** What the card shows: its content and the element it hangs from. */
type Shown = { key: string; anchor: VirtualAnchor | null; content: ReactNode };

/**
 * A card under the link or mention the pointer rests on, or the selection is on, in a Base UI
 * preview card. You say what it holds; it looks that up while the pointer or selection rests, opens
 * once the delay has passed and the content is ready (at its final size, never empty), keeps it
 * while the pointer moves onto it, and closes it on Escape or when typing starts. Each link's or
 * mention's content is kept, so the next one is ready at once. With a link popover in the editor,
 * the cursor's link is the popover's, and the card is for the pointer's links and selected mentions.
 * A 20rem card padded 0.75rem.
 *
 * It is Base UI's preview card rather than your shadcn/ui `hover-card`: the card opens against the
 * link or mention in the text, and in the editor's portal container, which `HoverCardContent`
 * doesn't pass on, and a preview card is not a popover (`EditorPopoverContent`): it opens on rest,
 * not on a press, and stays while the pointer moves onto it.
 */
export function LinkPreview({ children, fallback, maxWait = 1000, className, delay, closeDelay, ...props }: LinkPreviewProps) {
  const preview = useLinkPreview({ delay, closeDelay });
  const [, settled] = useReducer((n: number) => n + 1, 0);
  const entries = useRef(new Map<string, Entry>());
  const childrenRef = useLatest(children);

  // Start a lookup once per link or mention: while the pointer rests, or when the card switches to it.
  const load = (target: LinkPreviewTarget | null) => {
    if (!target) return null;
    const key = keyOf(target);
    let entry = entries.current.get(key);
    if (!entry) {
      const value = childrenRef.current(target);
      if (value instanceof Promise) {
        entry = { ready: false, promise: value };
        // A failed lookup is no card.
        value
          .then(
            (resolved) => entries.current.set(key, { ready: true, value: resolved }),
            () => entries.current.set(key, { ready: true, value: null }),
          )
          .finally(settled);
      } else entry = { ready: true, value };
      entries.current.set(key, entry);
    }
    return entry;
  };
  load(preview.pending);
  const target = preview.target;
  const key = target ? keyOf(target) : null;
  const entry = load(target);

  // A lookup slower than the delay gets `maxWait` more before the card opens with the fallback.
  const [overdue, setOverdue] = useState<string | null>(null);
  const waiting = key && entry && !entry.ready ? key : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setOverdue(waiting), maxWait);
    return () => clearTimeout(timer);
  }, [waiting, maxWait]);

  // While a switch to another link or mention waits for its content, the card stays as it was.
  const last = useRef<Shown | null>(null);
  let shown: Shown | null = null;
  if (key && entry) {
    if (entry.ready) shown = entry.value == null ? null : { key, anchor: preview.anchor, content: entry.value };
    else if (overdue === key) shown = { key, anchor: preview.anchor, content: <Pending promise={entry.promise} fallback={fallback} /> };
    else shown = last.current;
  }
  // Closing, the card fades out with what it last held rather than going empty first.
  const held = useRef<Shown | null>(null);
  const drawn = shown ?? held.current;
  useIsomorphicLayoutEffect(() => {
    last.current = shown;
    if (shown) held.current = shown;
  });

  return (
    <PreviewCard.Root open={!!shown} onOpenChange={(next) => !next && preview.close()}>
      <EditorPositioner parts={PreviewCard} anchor={drawn?.anchor} side="bottom" align="start" sideOffset={6}>
        <PreviewCard.Popup
          {...props}
          {...preview.popupProps}
          className={cn(
            "cn-link-preview-popup w-80 max-w-(--available-width) origin-(--transform-origin) overflow-hidden outline-none",
            "border bg-popover p-3 text-popover-foreground rounded-[10px] border-popover-foreground/12 shadow-[0_6px_18px_--alpha(var(--color-black)/2%),_0_3px_9px_--alpha(var(--color-black)/4%),_0_1px_1px_--alpha(var(--color-black)/4%)] cn-link-preview-popup-preview-radius",
            "cn-link-preview-popup-font-size text-sm leading-5",
            "transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0 dark:shadow-[0_3px_8px_--alpha(var(--color-black)/12.5%),_0_2px_5px_--alpha(var(--color-black)/12.5%),_0_1px_1px_--alpha(var(--color-black)/12.5%)] [:is([data-menu=blocks],[data-menu=blocks]_*)&]:shadow-none [:is([data-menu=toolbar],[data-menu=toolbar]_*)&]:rounded-[8px] cn-link-preview-popup-motion",
            className,
          )}
        >
          {drawn?.content}
        </PreviewCard.Popup>
      </EditorPositioner>
    </PreviewCard.Root>
  );
}

function Pending({ promise, fallback }: { promise: Promise<ReactNode>; fallback: ReactNode }) {
  const [resolved, setResolved] = useState<{ node: ReactNode } | null>(null);
  useEffect(() => {
    let live = true;
    setResolved(null);
    promise.then(
      (node) => live && setResolved({ node }),
      () => live && setResolved({ node: null }),
    );
    return () => {
      live = false;
    };
  }, [promise]);
  if (resolved) return <>{resolved.node}</>;
  return <>{fallback ?? <div data-slot="link-preview-pending" className="h-10 animate-pulse rounded-md bg-muted-foreground/16" />}</>;
}
