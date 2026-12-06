"use client";

import { PreviewCard } from "@base-ui/react/preview-card";
import { type HoverPreviewOptions, type PreviewTarget, useHoverPreview } from "@editor-components/hover-preview/react";
import { usePortalContainer } from "@editor-components/react";
import { type ReactNode, Suspense, use, useMemo } from "react";
import { cn } from "@/lib/utils";

export type { PreviewTarget };

export interface HoverPreviewProps extends HoverPreviewOptions {
  /**
   * What the card says for a link or mention: a page's title and first lines, a person's name and
   * role. A promise shows `fallback` until it settles. Return null for no card.
   */
  children: (target: PreviewTarget) => ReactNode | Promise<ReactNode>;
  /** Shown while `children` is loading. */
  fallback?: ReactNode;
  className?: string;
}

/**
 * A card under the link or mention the pointer rests on, in a Base UI preview card. You say what it
 * holds; it says when to show it, keeps it while the pointer moves onto it, and closes it on Escape
 * or when typing starts.
 */
export function HoverPreview({ children, fallback, className, delay, closeDelay }: HoverPreviewProps) {
  const preview = useHoverPreview({ delay, closeDelay });
  const container = usePortalContainer();
  const key = preview.target ? (preview.target.kind === "link" ? `link:${preview.target.href}` : `${preview.target.mentionKind}:${preview.target.id}`) : "";
  // One call per link or mention, not per render.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key is what identifies the target.
  const content = useMemo(() => (preview.target ? children(preview.target) : null), [key]);
  return (
    <PreviewCard.Root open={preview.open && content !== null} onOpenChange={(next) => !next && preview.close()}>
      <PreviewCard.Portal container={container}>
        <PreviewCard.Positioner anchor={preview.anchor} side="bottom" align="start" sideOffset={6} collisionPadding={8} className="z-50">
          <PreviewCard.Popup
            {...preview.popupProps}
            className={cn(
              "w-[min(var(--available-width),20rem)] origin-(--transform-origin) overflow-hidden outline-none",
              "rounded-editor-menu border-(length:--editor-menu-border-width) border-editor-menu-border bg-editor-menu-background p-3 text-editor-menu-foreground text-sm shadow-editor-menu",
              "transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-[0.98] data-starting-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:opacity-0",
              className,
            )}
          >
            {content instanceof Promise ? <Pending promise={content} fallback={fallback} /> : content}
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

function Pending({ promise, fallback }: { promise: Promise<ReactNode>; fallback: ReactNode }) {
  return (
    <Suspense fallback={fallback ?? <div className="h-10 animate-pulse rounded-md bg-editor-menu-hover" />}>
      <Resolved promise={promise} />
    </Suspense>
  );
}

function Resolved({ promise }: { promise: Promise<ReactNode> }) {
  return <>{use(promise)}</>;
}
