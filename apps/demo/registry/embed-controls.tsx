"use client";

import { Field } from "@base-ui/react/field";
import { Popover } from "@base-ui/react/popover";
import { Toolbar } from "@base-ui/react/toolbar";
import { type CompletionSource, completionSources, startCompletion } from "@editor-components/autocomplete";
import { type EmbedAlign, embedPicker, type PasteAs, pasteAs, pasteChoices, pastedLink, selectedEmbed } from "@editor-components/embed";
import { useEmbedPicker, useEmbedToolbar, usePastedLink } from "@editor-components/embed/react";
import { useEditorView, useExtension, usePortalContainer } from "@editor-components/react";
import { useBubbleMenu } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFArrowUpRight } from "sf-symbols-lib/monochrome/SFArrowUpRight";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFPlayRectangle } from "sf-symbols-lib/monochrome/SFPlayRectangle";
import { SFRectangleOnRectangle } from "sf-symbols-lib/monochrome/SFRectangleOnRectangle";
import { SFTextAligncenter } from "sf-symbols-lib/monochrome/SFTextAligncenter";
import { SFTextAlignleft } from "sf-symbols-lib/monochrome/SFTextAlignleft";
import { SFTextAlignright } from "sf-symbols-lib/monochrome/SFTextAlignright";
import { SFTextBelowPhoto } from "sf-symbols-lib/monochrome/SFTextBelowPhoto";
import { SFTrash } from "sf-symbols-lib/monochrome/SFTrash";
import { AutocompleteMenu, type MenuCompletion } from "@/components/ui/autocomplete-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { cn } from "@/lib/utils";

const button =
  "inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-[4px] px-1 text-editor-menu-muted outline-none hover:bg-editor-toolbar-hover hover:text-editor-menu-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-editor-accent";
const surface =
  "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu outline-none transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0";

/** The embed picker under an embed waiting for a link, or one being replaced: a field for the link and a button that embeds it. */
export function EmbedPicker({ className }: { className?: string }) {
  const picker = useEmbedPicker();
  const container = usePortalContainer();
  return (
    <Popover.Root open={picker.open} onOpenChange={(next, { reason }) => !next && picker.close(reason === "escape-key")}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={picker.anchor} side="bottom" align="center" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup
            aria-label={picker.replacing ? "Replace embed" : "Embed a link"}
            finalFocus={false}
            className={cn("w-[min(var(--available-width),18.75rem)] origin-(--transform-origin) p-2 text-sm", surface, className)}
          >
            {/* Remount per block, so a field never carries over to the next embed. */}
            {picker.open && <PickerForm key={picker.url} picker={picker} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PickerForm({ picker }: { picker: ReturnType<typeof useEmbedPicker> }) {
  const [url, setUrl] = useState(picker.url);
  const [error, setError] = useState(false);
  const hint = useId();
  // Takes focus as it opens; a stable ref, so it doesn't take it back on each keystroke.
  const focusOnMount = useCallback((input: HTMLInputElement | null) => {
    input?.focus({ preventScroll: true });
    input?.select();
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!picker.submit(url)) setError(true);
  };
  return (
    // The providers say what embeds, not the browser: a bare `youtu.be/…` is fine.
    <form noValidate className="flex flex-col gap-2" onSubmit={submit}>
      <Field.Root invalid={error} className="flex flex-col gap-1.5">
        <Field.Label className="sr-only">Link</Field.Label>
        <Field.Control
          ref={focusOnMount}
          type="url"
          value={url}
          placeholder="Paste in https://…"
          aria-describedby={hint}
          onValueChange={(value) => {
            setUrl(value);
            setError(false);
          }}
          className="h-7 w-full min-w-0 rounded-md bg-editor-menu-highlight/40 px-1.5 text-base outline-none ring-1 ring-editor-menu-border placeholder:text-editor-menu-muted focus-visible:ring-editor-accent data-invalid:ring-destructive sm:text-sm"
        />
        <Field.Error match className="text-destructive text-xs">
          This link can't be embedded. Try one from YouTube, Vimeo, Loom, Figma, CodePen, Google Maps, Spotify or X.
        </Field.Error>
      </Field.Root>
      <button
        type="submit"
        className="inline-flex h-7 w-full items-center justify-center rounded-md bg-primary px-2 font-medium text-primary-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {picker.replacing ? "Replace link" : "Embed link"}
      </button>
      <p id={hint} className="text-center text-editor-menu-muted text-xs leading-4">
        Works with YouTube, Vimeo, Loom, Figma, Google Maps and more.
      </p>
    </form>
  );
}

const ALIGNS: { align: EmbedAlign; label: string; icon: ReactNode }[] = [
  { align: "left", label: "Align left", icon: <SFTextAlignleft aria-hidden size={14} /> },
  { align: "center", label: "Align center", icon: <SFTextAligncenter aria-hidden size={14} /> },
  { align: "right", label: "Align right", icon: <SFTextAlignright aria-hidden size={14} /> },
];

/** An embed or bookmark selected whole, with no picker open over it. */
const blockSelected = (state: EditorState) => {
  const found = selectedEmbed(state);
  return !!found && !found.inCaption && !!found.node.attrs.url && embedPicker(state) === null;
};

/**
 * The toolbar of a selected embed or bookmark, inside its top corner: alignment (for a resized
 * embed), caption (⌘⌥M), the original page, replace, show as a bookmark or an embed, and delete.
 * Alt+F10 from the text moves focus into it; Escape goes back. A Base UI toolbar, styled by the
 * --editor-toolbar-* tokens.
 */
export function EmbedToolbar({ className }: { className?: string }) {
  const toolbar = useEmbedToolbar();
  const { open, menuProps } = useBubbleMenu({ shouldShow: blockSelected });
  const container = usePortalContainer();
  return (
    <Popover.Root open={open && toolbar.open}>
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={toolbar.anchor}
          side="top"
          align="end"
          // Inside the frame's top corner, 6px in.
          sideOffset={({ positioner }) => -positioner.height - 6}
          alignOffset={6}
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          className="z-40"
        >
          <Popover.Popup {...menuProps} initialFocus={false} finalFocus={false} role="presentation" className="font-editor outline-none">
            <Toolbar.Root
              aria-label={toolbar.kind === "bookmark" ? "Bookmark" : "Embed"}
              className={cn(
                "flex items-center gap-0.5 rounded-md border border-editor-toolbar-border bg-editor-toolbar-background p-0.5 text-editor-menu-foreground shadow-editor-toolbar",
                className,
              )}
            >
              {toolbar.sized &&
                ALIGNS.map((a) => (
                  <EditorTooltip key={a.align} label={a.label}>
                    <Toolbar.Button aria-label={a.label} aria-pressed={toolbar.align === a.align} className={button} onClick={() => toolbar.setAlign(a.align)}>
                      {a.icon}
                    </Toolbar.Button>
                  </EditorTooltip>
                ))}
              <EditorTooltip label="Caption" keys={["⌘", "⌥", "M"]}>
                <Toolbar.Button aria-label="Caption" aria-pressed={toolbar.caption} className={button} onClick={toolbar.toggleCaption}>
                  <SFTextBelowPhoto aria-hidden size={14} />
                </Toolbar.Button>
              </EditorTooltip>
              <EditorTooltip label={toolbar.provider ? `View on ${toolbar.provider}` : "View original"}>
                <Toolbar.Link
                  aria-label={toolbar.provider ? `View on ${toolbar.provider}` : "View original"}
                  href={toolbar.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={button}
                >
                  <SFArrowUpRight aria-hidden size={13} />
                </Toolbar.Link>
              </EditorTooltip>
              {toolbar.canConvert && (
                <EditorTooltip label={toolbar.kind === "embed" ? "Show as bookmark" : "Show as embed"}>
                  <Toolbar.Button aria-label={toolbar.kind === "embed" ? "Show as bookmark" : "Show as embed"} className={button} onClick={toolbar.convert}>
                    {toolbar.kind === "embed" ? <SFRectangleOnRectangle aria-hidden size={14} /> : <SFPlayRectangle aria-hidden size={14} />}
                  </Toolbar.Button>
                </EditorTooltip>
              )}
              {toolbar.kind === "embed" && (
                <EditorTooltip label="Replace">
                  <Toolbar.Button aria-label="Replace" className={button} onClick={toolbar.replace}>
                    <SFArrowClockwise aria-hidden size={14} />
                  </Toolbar.Button>
                </EditorTooltip>
              )}
              <EditorTooltip label="Delete">
                <Toolbar.Button aria-label="Delete" className={button} onClick={toolbar.remove}>
                  <SFTrash aria-hidden size={14} />
                </Toolbar.Button>
              </EditorTooltip>
            </Toolbar.Root>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const PASTE_ICONS: Record<PasteAs, ReactNode> = {
  embed: <SFPlayRectangle aria-hidden size={14} />,
  bookmark: <SFGlobe aria-hidden size={14} />,
  link: <SFLink aria-hidden size={14} />,
};

const VIDEO = new Set(["youtube", "vimeo", "loom"]);

/** The pasted link's choices, as a list the autocomplete menu shows under it. */
const pasteSource: CompletionSource<MenuCompletion> = (ctx) => {
  const choices = pasteChoices(ctx.state);
  const link = choices.length ? pastedLink(ctx.state) : null;
  if (!link) return null;
  return {
    from: link.from,
    to: link.to,
    filter: false,
    options: choices.map(({ kind, provider }) => ({
      label: kind === "embed" ? (provider && VIDEO.has(provider.name) ? "Embed video" : "Embed") : kind === "bookmark" ? "Bookmark" : "URL",
      section: "Paste as",
      icon: PASTE_ICONS[kind],
      apply: (view) => {
        pasteAs(kind, link)(view.state, view.dispatch);
        view.focus();
      },
    })),
  };
};

/**
 * The "Paste as" menu under a link just pasted on an empty line: Embed (when a provider takes it),
 * Bookmark, or URL to keep the link. The arrows move, Enter picks, Escape keeps the link. On
 * Autocomplete Menu; needs `defineEmbed()` with its default `paste: "menu"`.
 */
export function PasteMenu({ className }: { className?: string }) {
  const view = useEditorView();
  const link = usePastedLink();
  useExtension(useMemo(() => completionSources.of(pasteSource), []));
  // A paste opens the list, as a key asking for it would.
  useEffect(() => {
    if (link && view && pasteChoices(view.state).length) startCompletion(view.state, view.dispatch, view);
  }, [link, view]);
  return <AutocompleteMenu<MenuCompletion> aria-label="Paste as" trigger="http" menu="paste" className={cn("w-50", className)} />;
}

/** Everything embeds and bookmarks need around them: the toolbar of a selected one, the picker of one waiting, and the paste menu. */
export function EmbedControls() {
  return (
    <>
      <EmbedToolbar />
      <EmbedPicker />
      <PasteMenu />
    </>
  );
}
