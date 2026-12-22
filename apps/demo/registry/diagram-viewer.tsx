"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Toolbar } from "@base-ui/react/toolbar";
import { mermaid } from "@editor-components/mermaid";
import { useMermaidDiagram } from "@editor-components/mermaid/react";
import { keepFocus, useEditorView, useIsomorphicLayoutEffect, usePhrase, usePortalContainer } from "@editor-components/react";
import { type ComponentProps, type MouseEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/** The first opaque background behind `element`, for a JPEG's ground; white when there is none. */
function groundOf(element: Element | null): string {
  for (let at = element; at; at = at.parentElement) {
    const color = getComputedStyle(at).backgroundColor;
    const alpha = /rgba?\([^)]*?,\s*([\d.]+)\)$/.exec(color)?.[1];
    if (color !== "transparent" && (alpha === undefined || Number(alpha) === 1)) return color;
  }
  return "#fff";
}

export interface DiagramActionsProps {
  /**
   * Each button's classes: the header's size and padding. They are plain buttons, like the rest of a
   * code block's header, which its look draws.
   */
  className?: string | undefined;
}

/**
 * Expand and Download, for a code block's header: shown while the block draws a diagram (Mermaid's
 * preview). Expand opens the diagram over the page to zoom (`DiagramViewer`); Download saves it as a
 * JPEG on the page's background.
 */
export function DiagramActions({ className }: DiagramActionsProps) {
  const { shown, diagram } = useMermaidDiagram();
  const [open, setOpen] = useState<SVGSVGElement | null>(null);
  const say = usePhrase();
  if (!shown) return null;
  return (
    <>
      <EditorTooltip label={say("Expand")}>
        <button
          type="button"
          data-slot="diagram-viewer-expand"
          aria-label={say("Expand diagram")}
          className={className}
          onMouseDown={keepFocus()}
          onClick={() => setOpen(diagram())}
        >
          <EditorIcons.expand aria-hidden className="size-(--editor-icon-size)" />
        </button>
      </EditorTooltip>
      <EditorTooltip label={say("Download")}>
        <button
          type="button"
          data-slot="diagram-viewer-download"
          aria-label={say("Download diagram as JPEG")}
          className={className}
          onMouseDown={keepFocus()}
          onClick={() => {
            const svg = diagram();
            if (svg) void mermaid.download(svg, { type: "image/jpeg", background: groundOf(svg) });
          }}
        >
          <EditorIcons.download aria-hidden className="size-(--editor-icon-size)" />
        </button>
      </EditorTooltip>
      <DiagramViewer diagram={open} onClose={() => setOpen(null)} />
    </>
  );
}

/** `DiagramViewer`'s props; the rest go to the dialog's popup. */
export interface DiagramViewerProps extends Omit<ComponentProps<typeof DialogPrimitive.Popup>, "children"> {
  /** The diagram to show, or null while closed. */
  diagram: SVGSVGElement | null;
  /** Called on Escape, a click outside, or the bar's close button. */
  onClose: () => void;
}

/** A button of the zoom bar, over your ghost `Button`. */
const bar =
  "h-7 min-w-7 gap-0 rounded-(--editor-diagram-bar-radius) border-0 px-0 font-normal text-[length:inherit] text-inherit hover:bg-(--editor-diagram-bar-hover) hover:text-inherit focus-visible:ring-2 focus-visible:ring-[color:var(--editor-accent)] disabled:opacity-40 dark:hover:bg-(--editor-diagram-bar-hover)";

/** The viewer's bar: zoom out, the zoom (which resets it), zoom in, and close. */
function ZoomBar({ zoom, zoomTo }: { zoom: number; zoomTo: (next: number) => void }) {
  const say = usePhrase();
  return (
    <Toolbar.Root
      aria-label={say("Zoom")}
      data-slot="diagram-viewer-bar"
      className="-translate-x-1/2 absolute bottom-(--editor-diagram-bar-offset) left-1/2 flex items-center rounded-(--editor-diagram-bar-radius) bg-(--editor-diagram-bar-background) font-editor text-(--editor-diagram-bar-foreground) text-sm"
    >
      <Toolbar.Button
        render={<Button variant="ghost" />}
        aria-label={say("Zoom out")}
        className={bar}
        disabled={zoom <= mermaid.diagramZoom.min}
        onClick={() => zoomTo(mermaid.zoom(zoom, -1))}
      >
        <EditorIcons.zoomOut aria-hidden className="size-(--editor-icon-size)" />
      </Toolbar.Button>
      <Toolbar.Button
        render={<Button variant="ghost" />}
        aria-label={say("Reset zoom")}
        className={cn(bar, "w-[46px] text-(--editor-diagram-bar-muted) tabular-nums")}
        onClick={() => zoomTo(1)}
      >
        {Math.round(zoom * 100)}%
      </Toolbar.Button>
      <Toolbar.Button
        render={<Button variant="ghost" />}
        aria-label={say("Zoom in")}
        className={bar}
        disabled={zoom >= mermaid.diagramZoom.max}
        onClick={() => zoomTo(mermaid.zoom(zoom, 1))}
      >
        <EditorIcons.zoomIn aria-hidden className="size-(--editor-icon-size)" />
      </Toolbar.Button>
      <Toolbar.Separator
        render={<Separator orientation="vertical" />}
        className="mx-0.5 h-4 w-px bg-(--editor-diagram-bar-muted) opacity-40 data-vertical:self-center"
      />
      <DialogPrimitive.Close render={<Toolbar.Button render={<Button variant="ghost" />} aria-label={say("Close")} className={bar} />}>
        <EditorIcons.collapse aria-hidden className="size-(--editor-icon-size)" />
      </DialogPrimitive.Close>
    </Toolbar.Root>
  );
}

/**
 * A diagram over the page, as large as fits inside `--editor-diagram-inset`: a click zooms in where
 * it lands, and the bar near the bottom zooms out and in by halves, from 50% to 400%, its percentage
 * going back to 100%. Scrolls when zoomed past the window; Escape or the last button closes it.
 * Base UI's Dialog, with its bar a Base UI Toolbar.
 */
export function DiagramViewer({ diagram, onClose, className, ...props }: DiagramViewerProps) {
  const container = usePortalContainer();
  const view = useEditorView();
  const say = usePhrase();
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  // The point to keep in place as the zoom changes: where it is on the diagram, and on the screen.
  const anchor = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null);
  const size = diagram ? mermaid.diagramSize(diagram) : { width: 0, height: 0 };

  // Each time it opens: at 100%, the whole diagram as large as the window allows.
  useEffect(() => {
    if (!diagram) return;
    setZoom(1);
    const measure = () => {
      const inset = Number.parseFloat(getComputedStyle(scroller.current ?? document.documentElement).getPropertyValue("--editor-diagram-inset")) || 32;
      const { width, height } = mermaid.diagramSize(diagram);
      setFit(Math.min((window.innerWidth - 2 * inset) / width, (window.innerHeight - 2 * inset) / height));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [diagram]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after each zoom, once the diagram has its new size
  useIsomorphicLayoutEffect(() => {
    const at = anchor.current;
    const box = shown.current?.getBoundingClientRect();
    if (!at || !box || !scroller.current) return;
    anchor.current = null;
    scroller.current.scrollLeft += box.left + at.fx * box.width - at.x;
    scroller.current.scrollTop += box.top + at.fy * box.height - at.y;
  }, [zoom]);

  /** Zoom to `next`, keeping the point at `x`, `y` on screen (the middle of the window by default) where it is. */
  const zoomTo = (next: number, x = window.innerWidth / 2, y = window.innerHeight / 2) => {
    const box = shown.current?.getBoundingClientRect();
    if (box?.width && box.height) anchor.current = { fx: (x - box.left) / box.width, fy: (y - box.top) / box.height, x, y };
    setZoom(next);
  };
  const clickZoom = (e: MouseEvent) => zoomTo(zoom >= mermaid.diagramZoom.max ? 1 : mermaid.zoom(zoom, 1), e.clientX, e.clientY);

  return (
    <Dialog open={diagram !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal container={container}>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-(--editor-diagram-backdrop)" />
        <DialogPrimitive.Popup
          aria-label={say("Diagram")}
          data-slot="diagram-viewer"
          initialFocus={scroller}
          finalFocus={() => view?.dom ?? true}
          className={cn("fixed inset-0 z-50 outline-none", className)}
          {...props}
        >
          {/* Focused on opening, so the arrow keys scroll a zoomed diagram. */}
          <div ref={scroller} tabIndex={-1} data-slot="diagram-viewer-scroller" className="size-full overflow-auto outline-none">
            <div className="grid min-h-full w-max min-w-full place-items-center p-(--editor-diagram-inset)">
              <div
                ref={shown}
                role="img"
                data-slot="diagram-viewer-diagram"
                aria-label={say("Diagram")}
                className={cn("[&>svg]:size-full [&>svg]:max-w-none!", zoom >= mermaid.diagramZoom.max ? "cursor-zoom-out" : "cursor-zoom-in")}
                style={{ width: size.width * fit * zoom, height: size.height * fit * zoom }}
                onClick={clickZoom}
                // biome-ignore lint/security/noDangerouslySetInnerHtml: the diagram already on the page, drawn by Mermaid at its strict security level.
                dangerouslySetInnerHTML={{ __html: diagram?.outerHTML ?? "" }}
              />
            </div>
          </div>
          <ZoomBar zoom={zoom} zoomTo={zoomTo} />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
