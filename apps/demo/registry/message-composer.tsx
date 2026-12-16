"use client";

import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { useMergedRef } from "@editor-components/react";
import { composerScopedTokens } from "@editor-components/react/tokens";
import { type ComponentProps, type ComponentRef, forwardRef, type ReactNode, useState } from "react";
import { MenuPlacement } from "@/components/ui/autocomplete-menu";
import { scopedTokens } from "@/components/ui/scoped-tokens";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { LinkPopover } from "@/components/ui/link-popover";
import { cn } from "@/lib/utils";
import { Attachment, Attachments, PastedAttachment } from "./message-composer-attachments";
import { Attach, Cancel, Send, Stop } from "./message-composer-buttons";

export { useComposer };
export { defineMessage, type MessageBlock, type MessageOptions } from "./message-composer-extension";
export type { PastedAttachmentProps } from "./message-composer-attachments";
export { type MessageComposerSendProps, useFilePicker } from "./message-composer-buttons";

export interface MessageComposerProps extends ComponentProps<typeof ComposerPrimitive.Root> {
  /** Which side menus open on: above the box (`top`), for one at the bottom of its window, or below the line (`bottom`). */
  menuSide?: "top" | "bottom" | undefined;
  /** Whether `:` offers emoji. Default true. */
  emoji?: boolean | undefined;
  /**
   * Whether the box sits under a conversation, as a reply box (`data-docked`): its text then scrolls
   * past --editor-composer-docked-max-height, where a style sets one.
   */
  docked?: boolean | undefined;
}

// A list's items keep a little air, unless a style says otherwise.
const composerScope = scopedTokens(["composer"], composerScopedTokens, { "list-item-gap": "0.125rem" });

/**
 * A message box, inside an editor whose extension has `defineComposer()` and `defineMessage()`:
 * `<Editor.Root extension={message}>`, or `<Editor.Provider>` for a view you own. It draws the box,
 * a border that darkens as the text takes focus, by the --editor-composer-* tokens. What goes in it
 * is yours: `MessageComposer.Content` for the text, `MessageComposer.Send`, and any control of your
 * own, which reaches the editor through `useComposer`, `useEditorState` and `useCommand`. Its state
 * is on it (`data-empty`, `data-multiline`, `data-focused`, `data-editing`, `data-pending`) for a
 * layout to select. The link popover and the `:` emoji menu are built in, and every menu inside opens
 * against `menuAnchor`.
 */
const Root = forwardRef<ComponentRef<typeof ComposerPrimitive.Root>, MessageComposerProps>(function Root(
  { className, menuSide = "top", emoji = true, docked, style, children, ...props },
  ref,
) {
  // Menus above the text open above the whole box, not over its top edge.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useMergedRef(setBox, ref);
  return (
    <ComposerPrimitive.Root
      ref={boxRef}
      data-slot="message-composer"
      data-docked={docked ? "" : undefined}
      className={cn(
        "group/composer flex flex-col gap-(--editor-composer-gap) rounded-editor-composer border-(length:--editor-composer-border-width) border-editor-composer-border bg-editor-composer-background p-(--editor-composer-padding) shadow-editor-composer transition-[border-color,box-shadow] duration-(--editor-composer-duration) ease-(--editor-composer-easing) focus-within:border-editor-composer-focus-border focus-within:shadow-editor-composer-focus motion-reduce:transition-none",
        className,
      )}
      style={{ ...composerScope.outer, ...style }}
      {...props}
    >
      <MenuPlacement side={menuSide} clearance={menuSide === "top" ? box : null}>
        <MenuAnchorPlacement>
          {children}
          <LinkPopover />
          {emoji && <EmojiMenu />}
        </MenuAnchorPlacement>
      </MenuPlacement>
    </ComposerPrimitive.Root>
  );
});

/** Menus inside open against the box's `menuAnchor`; at the caret, where an outer `MenuPlacement` says. */
function MenuAnchorPlacement({ children }: { children: ReactNode }) {
  const { menuAnchor } = useComposer();
  if (!menuAnchor) return children;
  return (
    <MenuPlacement anchor={menuAnchor} sideOffset={undefined} alignOffset={undefined} followChip={undefined}>
      {children}
    </MenuPlacement>
  );
}

/** The text, at least --editor-composer-multiline-min-height tall (1lh) once it has a row to itself, scrolling past --editor-composer-max-height (--editor-composer-docked-max-height in a docked box); expanded (`Expand`), as tall as --editor-composer-expanded-height. */
const Content = forwardRef<ComponentRef<typeof ComposerPrimitive.Content>, ComponentProps<typeof ComposerPrimitive.Content>>(function Content(
  { className, style, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Content
      ref={ref}
      style={{ ...composerScope.inner, ...style }}
      // A line Shift+Enter starts is a paragraph, which sits right under the last, as a line does.
      className={cn(
        "max-h-(--editor-composer-max-height) group-data-docked/composer:max-h-(--editor-composer-docked-max-height,var(--editor-composer-max-height)) group-data-expanded/composer:h-(--editor-composer-expanded-height,min(60vh,40rem)) group-data-expanded/composer:max-h-none [--editor-block-gap:0] group-data-multiline/composer:[--editor-min-height:var(--editor-composer-multiline-min-height,1lh)] min-h-0 flex-1 overflow-y-auto px-(--editor-composer-text-inset) [scrollbar-width:thin] [scrollbar-color:var(--editor-composer-scrollbar-color,auto)]",
        className,
      )}
      {...props}
    />
  );
});

/** Above the text: a formatting toolbar, files attached. */
const Header = forwardRef<ComponentRef<typeof ComposerPrimitive.Header>, ComponentProps<typeof ComposerPrimitive.Header>>(function Header(props, ref) {
  return <ComposerPrimitive.Header ref={ref} data-slot="message-composer-header" {...props} />;
});

/**
 * Gives the text more room, and takes it back, its icon turning: ⤢, then ⤡. The box goes back to its
 * size when it is emptied. Place it, and when it shows (once the text is multiline, say), in the box's style.
 */
const Expand = forwardRef<ComponentRef<typeof ComposerPrimitive.Expand>, ComponentProps<typeof ComposerPrimitive.Expand>>(function Expand(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Expand
      ref={ref}
      className={cn(
        "group/expand flex size-7 items-center justify-center rounded-full text-(--editor-muted) outline-none hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground) focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    >
      <EditorIcons.expand className="size-3.5 group-aria-pressed/expand:hidden" />
      <EditorIcons.collapse className="hidden size-3.5 group-aria-pressed/expand:block" />
    </ComposerPrimitive.Expand>
  );
});

/** A row for buttons, under the text or beside it: `Start`, then `End`. */
const Footer = forwardRef<ComponentRef<typeof ComposerPrimitive.Footer>, ComponentProps<typeof ComposerPrimitive.Footer>>(function Footer(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Footer
      ref={ref}
      data-slot="message-composer-footer"
      className={cn("flex items-center gap-2 p-(--editor-composer-footer-padding)", className)}
      {...props}
    />
  );
});

/** The footer's start, taking the room the end leaves: attach, emoji, formatting. */
const Start = forwardRef<ComponentRef<typeof ComposerPrimitive.Start>, ComponentProps<typeof ComposerPrimitive.Start>>(function Start(
  { className, ...props },
  ref,
) {
  return (
    <ComposerPrimitive.Start ref={ref} data-slot="message-composer-start" className={cn("flex min-w-0 flex-1 items-center gap-1", className)} {...props} />
  );
});

/** The footer's end, at the end with a `Start` or without: a model picker, then send. */
const End = forwardRef<ComponentRef<typeof ComposerPrimitive.End>, ComponentProps<typeof ComposerPrimitive.End>>(function End({ className, ...props }, ref) {
  return <ComposerPrimitive.End ref={ref} data-slot="message-composer-end" className={cn("ms-auto flex flex-none items-center", className)} {...props} />;
});

/**
 * The box and its parts, in an editor of yours:
 * `<Editor.Root extension={extension}><MessageComposer onSend={send}><MessageComposer.Content /><MessageComposer.Send /></MessageComposer></Editor.Root>`.
 * where `extension` is made once, outside the component: `union(defineComposer(), defineMessage())`.
 * With `defineComposer({ attachments: true })`, files pasted or dropped go to `MessageComposer.Attachments`, through `upload`.
 */
export const MessageComposer = Object.assign(Root, {
  Content,
  Header,
  Footer,
  Start,
  End,
  Attach,
  Send,
  Stop,
  Cancel,
  Expand,
  Attachments,
  Attachment,
  PastedAttachment,
});
