// notion's copy of registry/blocks/notion-page/notion-page.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { autocompletion } from "@editor-components/autocomplete";
import { comments } from "@editor-components/comments";
import { composer, type SentMessage } from "@editor-components/composer";
import { createState } from "@editor-components/core";
import { clipboard } from "@editor-components/extensions/clipboard";
import { blockJSON } from "@editor-components/extensions/clipboard/block-json";
import { pageAttrsOf, pageTitleOf } from "@editor-components/page";
import { suggestions } from "@editor-components/review";
import { isImageIcon } from "@editor-components/page/react";
import { keepFocus, useCommand, useEditorState } from "@editor-components/react";
import type { Slice } from "prosemirror-model";
import { type ComponentProps, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFHouse } from "sf-symbols-lib/monochrome/SFHouse";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { SFStar } from "sf-symbols-lib/monochrome/SFStar";
import { SFTray } from "sf-symbols-lib/monochrome/SFTray";
import { CommentPopover } from "@/registry/styles/notion/comment-composer";
import { message } from "@/registry/styles/notion/message-composer";
import { CommentThreads, type Threads } from "@/registry/styles/notion/comment-threads";
import { commentOnBlock, pageSetup, PageEditor } from "@/registry/styles/notion/page-editor";
import { people } from "@/registry/styles/notion/sample-data";
import { BlockHandle } from "@/registry/styles/notion/block-handle";
import type { MoveDestination, MoveToOptions } from "@/registry/styles/notion/block-menu-sections";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuTrigger } from "@/registry/styles/notion/editor-menu";
import { EmojiMenu } from "@/registry/styles/notion/emoji-menu";
import type { LinkSuggestion } from "@/registry/styles/notion/link-popover";
import { MentionMenu } from "@/registry/styles/notion/mention-menu";
import { PageAppearanceItems, PageHeader } from "@/registry/styles/notion/page-header";
import { PageOutline } from "@/registry/styles/notion/page-outline";
import { EditorTooltipProvider } from "@/registry/styles/notion/editor-tooltip";
import { StylePortal } from "@/components/ui/color-palette";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notionEmojiKeywords, notionEmojiRank, notionPalette } from "@/registry/styles/notion/notion-data";
import { NotionMenus, notionMentions } from "@/registry/styles/notion/notion-menus";
import { NotionToolbar } from "@/registry/styles/notion/notion-toolbar";
import "@/registry/blocks/notion-page/notion.css";

const CONTENT = `<h1 data-node="title">Launch plan</h1><p>Type <code>/</code> for blocks, or Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>. Select text for the toolbar.</p><h3>This week</h3><ul><li><input type="checkbox" checked><p>Write the one-pager</p><ul><li><p>Goals and non-goals</p></li></ul></li><li><input type="checkbox"><p>Ship the gallery</p></li></ul><h3>Launch</h3><p>Launch when the error rate stays under <span data-node="math-inline">0.1\\%</span> for a day.</p><p></p>`;

// The `/` and `@` menus are Notion's own (NotionMenus). A mention is one character to the caret:
// the arrows step over it rather than select it. Its lists are flat, as Notion's are: an item of any
// kind holds any blocks. Tab nests a block in a list, toggle or quote above it; under a paragraph it
// does nothing, as the page has no indented paragraphs.
const notionPage = pageSetup({
  mentions: { selectable: false },
  placeholder: "Press / to insert blocks",
  title: "New page",
  lists: "flat",
  blockKeys: { tabNests: true },
  // Edits in quick succession at one place undo together, two quick Backspaces that lift an item
  // included; paced ones undo one at a time. Undo reaches far back, as Notion's does.
  history: { depth: 1000 },
  // Tab in code inserts a tab, as Notion's does.
  codeBlock: { indentUnit: "	" },
  palette: notionPalette,
});
// Blocks copied from Notion paste as themselves; the block menu's Suggest edits records edits as suggestions.
const extension = [comments(), suggestions(), clipboard.sourceReader.of(blockJSON)];
/** A reaction's comment: the emoji alone, as a message the thread shows. */
const reaction = [composer(), message()];
const reactionDoc = (emoji: string) => createState(reaction, { content: `<p>${emoji}</p>` }).doc;

/** You, who writes the comments; and the block menu's footer, where the app would know who edited each block. */
const lastEdited = () => ({ name: "Ada Lovelace", when: "Today at 9:41 AM" });

const PAGES = [
  { icon: "🚀", title: "Launch plan", active: true },
  { icon: "📓", title: "Meeting notes" },
  { icon: "🗺️", title: "Roadmap" },
  { icon: "📚", title: "Reading list" },
];

/** Where the block menu's Move to takes a block: the sidebar's other pages. */
const DESTINATIONS: MoveDestination[] = PAGES.filter((p) => !p.active).map((p) => ({ id: p.title, label: p.title, icon: p.icon }));

/** The blocks moved to each other page, by its title, as an app would store them; here, while the page is open. */
type MovedBlocks = ReadonlyMap<string, readonly Slice[]>;

/** The other pages' moved blocks, and Move to, which appends to them. */
function useMoveTo(): [MovedBlocks, MoveToOptions] {
  const [moved, setMoved] = useState<MovedBlocks>(() => new Map());
  const moveTo = useMemo<MoveToOptions>(
    () => ({
      destinations: DESTINATIONS,
      onMove: (page, blocks) => setMoved((pages) => new Map(pages).set(page.id, [...(pages.get(page.id) ?? []), blocks])),
    }),
    [],
  );
  return [moved, moveTo];
}

/** What ⌘K offers under its field, as Notion's "Recents": the other pages, one deeper in with its path. */
const RECENTS: LinkSuggestion[] = [
  ...PAGES.filter((p) => !p.active).map((p) => ({ title: p.title, href: `https://www.notion.so/${p.title.toLowerCase().replace(/\s+/g, "-")}` })),
  { title: "Q3 milestones", href: "https://www.notion.so/q3-milestones", description: "Roadmap" },
];

/**
 * A Notion page: the sidebar, the top bar with the page's icon, title and ⋯ menu, and the page,
 * with Notion's `/` and `@` menus, its toolbar, comments in the margin and the outline at its edge.
 * It fills its parent and lays out by its own width.
 */
export function NotionPage({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  // The page's column, where the outline sits at the right edge, below the top bar.
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  // Where the page menu's ⋯ goes, at the top bar's end, and where the page's icon and title go, at its start.
  const [menuSlot, setMenuSlot] = useState<HTMLSpanElement | null>(null);
  const [crumbSlot, setCrumbSlot] = useState<HTMLSpanElement | null>(null);
  const [moved, moveTo] = useMoveTo();
  return (
    <StylePortal look="notion" palette={notionPalette}>
      <EditorTooltipProvider side="bottom" delay={330}>
        <div
          data-slot="notion-page"
          data-style="notion"
          className={cn(
            "style-notion @container flex min-h-0 flex-1 flex-row bg-background text-foreground font-[family-name:ui-sans-serif,_-apple-system,_BlinkMacSystemFont,_Segoe_UI_Variable_Display,_Segoe_UI,_Helvetica,_Apple_Color_Emoji,_Arial,_sans-serif]",
            className,
          )}
          {...props}
        >
          <Sidebar moved={moved} />
          <div ref={setColumn} className="relative flex min-w-0 flex-1 flex-col">
            <TopBar menuSlot={setMenuSlot} crumbSlot={setCrumbSlot} />
            <Page column={column} menuSlot={menuSlot} crumbSlot={crumbSlot} moveTo={moveTo} />
          </div>
        </div>
      </EditorTooltipProvider>
    </StylePortal>
  );
}

function Page({
  column,
  menuSlot,
  crumbSlot,
  moveTo,
}: {
  column: HTMLElement | null;
  menuSlot: HTMLElement | null;
  crumbSlot: HTMLElement | null;
  moveTo: MoveToOptions;
}) {
  // A comment marks its text, as Notion's do, and its thread is kept here, by the anchor's id: the
  // app's, wherever it stores them.
  const [commenting, setCommenting] = useState(false);
  const comment = () => setCommenting(true);
  const [threads, setThreads] = useState<Threads>(() => new Map());
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const post = (id: string, message: SentMessage) =>
    setThreads((all) => new Map(all).set(id, [...(all.get(id) ?? []), { author: lastEdited().name, message }]));
  // The page's title is its first node, and its icon a setting on the document.
  const content = useMemo(() => {
    const doc = createState(notionPage, { content: CONTENT }).doc.toJSON();
    return { ...doc, attrs: { ...doc.attrs, icon: "🚀" } };
  }, []);
  return (
    // The page spans the scroller: its text column is the style's, and its gutters Notion's 96px (24px on a phone, with less room above the header).
    <div
      ref={setScroller}
      className="relative min-h-0 flex-1 overflow-y-auto [--editor-page-gutter:24px] [scrollbar-width:thin] @min-[640px]:[--editor-page-gutter:96px]"
    >
      {/* The room below the last block is the page's own: a click there starts a block at the end. */}
      <PageEditor.Root defaultContent={content} setup={notionPage} extensions={extension}>
        <PageHeader />
        <PageEditor.Content className="pb-24" />
        <BlockHandle palette={notionPalette} onComment={commentOnBlock(comment)} moveRows={false} moveTo={moveTo} suggestEdits lastEdited={lastEdited} />
        {/* Notion's `:` is a grid of emoji alone, three rows of twelve, found by name and keyword, in its order. */}
        <EmojiMenu columns={12} limit={36} matchBy="search" rank={notionEmojiRank} keywords={notionEmojiKeywords} />
        <NotionToolbar
          onComment={comment}
          onReact={(view, emoji) => {
            const id = `comment-${crypto.randomUUID()}`;
            if (comments.add(id)(view.state, view.dispatch)) post(id, { doc: reactionDoc(emoji), attachments: [] });
          }}
        />
        <CommentPopover
          open={commenting}
          onOpenChange={setCommenting}
          align="center"
          sideOffset={4}
          layout="row"
          leading={<Avatar name={lastEdited().name} size={24} />}
          actions={<CommentActions />}
          onSend={(view, message) => {
            const id = `comment-${crypto.randomUUID()}`;
            if (comments.add(id)(view.state, view.dispatch)) post(id, message);
          }}
        >
          <MentionMenu sections={notionMentions(people)} />
        </CommentPopover>
        <CommentThreads threads={threads} onReply={post} container={scroller} avatar={(author) => <Avatar name={author} size={20} />} />
        <PageEditor.Controls linkSuggestions={RECENTS} mediaBreakout={false} />
        <NotionMenus people={people} />
        <Outline container={column} />
        <PageMenu container={menuSlot} />
        <PageCrumb container={crumbSlot} />
      </PageEditor.Root>
    </div>
  );
}

const Avatar = ({ name, size }: { name: string; size: number }) => <UserAvatar name={name} size={size} color="#e16259" fontSize={11} />;

/** Before send in the comment box, as Notion's: a paperclip, and @, which opens the mention menu. */
function CommentActions() {
  const run = useCommand();
  const icon = "flex size-6 items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted cn-notion-page-icon";
  return (
    <>
      <span aria-hidden className={icon}>
        <EditorIcons.attach className="size-4" />
      </span>
      {/* Your ghost Button, at the page's size. */}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Mention"
        className="size-6 rounded-[6px] border-0 bg-clip-border transition-none hover:text-muted-foreground aria-expanded:text-muted-foreground dark:hover:bg-accent active:not-aria-[haspopup]:translate-y-[1px] [&_svg:not([class*='size-'])]:size-4 data-active:text-primary hover:bg-muted text-foreground/95 data-popup-open:bg-muted aria-expanded:bg-muted active:[&:not([aria-haspopup])]:[translate:none] cn-notion-page"
        onMouseDown={keepFocus()}
        onClick={() => run(autocompletion.openWith("@"))}
      >
        <EditorIcons.at className="size-4" />
      </Button>
    </>
  );
}

/** The sidebar, its pages each with the number of blocks moved to it, once there are some. */
function Sidebar({ moved }: { moved: MovedBlocks }) {
  const row = "flex h-[30px] items-center gap-2 rounded-[6px] px-2 text-[14px] font-medium";
  const nav = [
    { label: "Search", Icon: SFMagnifyingglass },
    { label: "Home", Icon: SFHouse },
    { label: "Inbox", Icon: SFTray },
  ];
  return (
    <nav
      aria-hidden
      className="hidden w-60 shrink-0 flex-col gap-px border-muted-foreground/17.5 border-e bg-border/24 px-2 pt-2 text-foreground/76.5 dark:text-primary-foreground/56.5 @min-[880px]:flex"
    >
      <div className="flex h-8 items-center gap-2 px-2 font-medium text-foreground text-[14px]">
        <span className="flex size-[22px] items-center justify-center rounded-[4px] bg-destructive/66.5 dark:bg-destructive/88 font-semibold text-[12px] text-white">
          A
        </span>
        <span className="truncate">Atlas</span>
        <SFChevronDown size={10} className="opacity-60" />
        <span className="ms-auto flex size-7 items-center justify-center">
          <SFSquareAndPencil size={16} />
        </span>
      </div>
      {nav.map(({ label, Icon }) => (
        <div key={label} className={row}>
          <Icon size={16} />
          {label}
        </div>
      ))}
      <div className="mt-4 mb-px flex h-[30px] items-center px-2 font-medium text-muted-foreground/95.5 dark:text-primary-foreground/56.5 text-[12px]">
        Private
      </div>
      {PAGES.map((p) => (
        <div key={p.title} className={p.active ? `${row} bg-muted text-foreground` : row}>
          <span className="w-5 text-center text-[16px] leading-none">{p.icon}</span>
          <span className="truncate">{p.title}</span>
          {moved.has(p.title) && (
            <span className="ms-auto text-muted-foreground/95.5 dark:text-primary-foreground/56.5 text-[12px]">{moved.get(p.title)?.length}</span>
          )}
        </div>
      ))}
    </nav>
  );
}

function TopBar({ menuSlot, crumbSlot }: { menuSlot: (slot: HTMLSpanElement | null) => void; crumbSlot: (slot: HTMLSpanElement | null) => void }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-1 px-3 text-[14px] leading-[1.2]">
      <span aria-hidden className="hidden h-6 items-center rounded-[4px] px-1.5 text-foreground/62 @min-[880px]:hidden @min-[480px]:flex">
        Atlas
      </span>
      <span aria-hidden className="hidden text-muted-foreground/70.5 @min-[880px]:hidden @min-[480px]:inline">
        /
      </span>
      <span ref={crumbSlot} aria-hidden className="flex h-6 min-w-0 items-center gap-1.5 rounded-[4px] px-1.5" />
      <div className="ms-auto flex items-center gap-1">
        <span aria-hidden className="contents">
          <span className="hidden px-2 text-muted-foreground/95.5 dark:text-primary-foreground/56.5 @min-[560px]:inline">Edited just now</span>
          <span className="flex h-7 items-center rounded-[4px] px-2">Share</span>
          <span className="flex size-7 items-center justify-center">
            <SFStar size={16} />
          </span>
        </span>
        <span ref={menuSlot} className="contents" />
      </div>
    </div>
  );
}

/** The outline at the page's right edge, below the cover while the page has one. */
function Outline({ container }: { container: HTMLElement | null }) {
  const { cover } = useEditorState(pageAttrsOf);
  return <PageOutline container={container} className={`hidden @min-[880px]:block ${cover ? "top-[calc(44px+min(30vh,280px)+32px)]" : "top-[174px]"}`} />;
}

/** The top bar's page: its icon and title as the page has them, "New page" while untitled. */
function PageCrumb({ container }: { container: HTMLElement | null }) {
  const { icon } = useEditorState(pageAttrsOf);
  const title = useEditorState(pageTitleOf);
  if (!container) return null;
  return createPortal(
    <>
      {icon &&
        (isImageIcon(icon) ? (
          <img src={icon} alt="" className="size-4 rounded-[3px] object-cover" />
        ) : (
          <span className="text-[16px] leading-none">{icon}</span>
        ))}
      <span className="truncate">{title || "New page"}</span>
    </>,
    container,
  );
}

/** ⋯ at the top bar's end: the page's typeface, Small text and Full width, as Notion's page menu has them at its top. */
function PageMenu({ container }: { container: HTMLElement | null }) {
  if (!container) return null;
  return createPortal(
    <EditorMenu>
      <EditorMenuTrigger
        aria-label="Page settings"
        className="flex size-7 items-center justify-center rounded-[6px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SFEllipsis size={16} />
      </EditorMenuTrigger>
      <EditorMenuContent align="end" className="w-[265px]">
        <PageAppearanceItems />
      </EditorMenuContent>
    </EditorMenu>,
    container,
  );
}
