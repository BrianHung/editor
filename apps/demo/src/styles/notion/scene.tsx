import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFHouse } from "sf-symbols-lib/monochrome/SFHouse";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { SFStar } from "sf-symbols-lib/monochrome/SFStar";
import { SFTray } from "sf-symbols-lib/monochrome/SFTray";
import { addComment, defineComments } from "@editor-components/comments";
import { parseContent, resolveExtension, union } from "@editor-components/core";
import { undoGrouping } from "@editor-components/extensions/history";
import { pageTitleOf } from "@editor-components/page";
import { isImageIcon, usePageAttrs } from "@editor-components/page/react";
import { keepFocus, useCommand, useEditorState } from "@editor-components/react";
import { openCompletionWith } from "@editor-components/autocomplete";
import type { SentMessage } from "@editor-components/composer";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CommentPopover } from "@/components/comment-composer";
import { commentOnBlock, definePage, PageEditor } from "@/components/page-editor";
import { PageHeader } from "@/components/ui/page-header";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { MentionMenu } from "@/components/ui/mention-menu";
import type { LinkSuggestion } from "@/components/ui/link-popover";
import { PageOutline } from "@/components/ui/page-outline";
import { Avatar, ld, SceneFrame } from "../kit";
import { palette } from "./palette";
import { people } from "../people";
import { PageComments, type Threads } from "./comments";
import { NOTION_MENTIONS, NotionMenus } from "./menus";
import { NotionPageMenu } from "./page-menu";
import { NotionToolbar } from "./toolbar";
import { NOTION_EMOJI_KEYWORDS, NOTION_EMOJI_RANK } from "./emoji";

const INK = ld("#2c2c2b", "#f0efed");
const MUTED = ld("#7d7a75", "#9b9b9b");
/** "Edited 10h ago" and the sidebar's section headings: Notion's tertiary text. */
const FAINT = ld("#a19e99", "#9b9b9b");
const SIDEBAR = ld("#f9f8f7", "#202020");
const SIDEBAR_TEXT = ld("#5f5e59", "#9b9b9b");
const DIVIDER = ld("#f0efed", "rgb(255 255 255 / 0.055)");
const FONT = "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI Variable Display', 'Segoe UI', Helvetica, 'Apple Color Emoji', Arial, sans-serif";

const CONTENT = `<p>Type <code>/</code> for blocks, or Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>. Select text for the toolbar.</p><h3>This week</h3><ul><li><input type="checkbox" checked><p>Write the one-pager</p><ul><li><p>Goals and non-goals</p></li></ul></li><li><input type="checkbox"><p>Ship the gallery</p></li></ul><h3>Launch</h3><p>Launch when the error rate stays under <span data-node="math_inline">0.1\\%</span> for a day.</p><p></p>`;

// The `/` and `@` menus are Notion's own (NotionMenus). A mention is one character to the caret:
// the arrows step over it rather than select it. Its lists are flat, as Notion's are: an item of any
// kind holds any blocks. Tab nests a block in a list, toggle or quote above it; under a paragraph it
// does nothing, as the page has no indented paragraphs.
const page = definePage({
  mentions: { selectable: false },
  placeholder: "Press / to insert blocks",
  title: "New page",
  lists: "flat",
  blockKeys: { tabNests: true },
  // Edits in quick succession at one place undo together, two quick Backspaces that lift an item
  // included; paced ones undo one at a time. Undo reaches far back, as Notion's does.
  history: { group: undoGrouping.nearby, depth: 1000 },
  // Tab in code inserts a tab, as Notion's does.
  codeBlock: { indentUnit: "	" },
  palette,
});
const extension = union(page, defineComments());
let comments = 0;
/** The block menu's footer; the app would know who edited each block. */
const lastEdited = () => ({ name: "Ada Lovelace", when: "Today at 9:41 AM" });

const PAGES = [
  { icon: "🚀", title: "Launch plan", active: true },
  { icon: "📓", title: "Meeting notes" },
  { icon: "🗺️", title: "Roadmap" },
  { icon: "📚", title: "Reading list" },
];

/** What ⌘K offers under its field, as Notion's "Recents": the other pages, one deeper in with its path. */
const RECENTS: LinkSuggestion[] = [
  ...PAGES.filter((p) => !p.active).map((p) => ({ title: p.title, href: `https://www.notion.so/${p.title.toLowerCase().replace(/\s+/g, "-")}` })),
  { title: "Q3 milestones", href: "https://www.notion.so/q3-milestones", description: "Roadmap" },
];

export function NotionScene() {
  // The page's column, where the outline sits at the right edge, below the top bar.
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  // Where the page menu's ⋯ goes, at the top bar's end, and where the page's icon and title go, at its start.
  const [menuSlot, setMenuSlot] = useState<HTMLSpanElement | null>(null);
  const [crumbSlot, setCrumbSlot] = useState<HTMLSpanElement | null>(null);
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
    const doc = parseContent(resolveExtension(page).schema, `<h1 data-node="title">Launch plan</h1>${CONTENT}`).toJSON();
    return { ...doc, attrs: { ...doc.attrs, icon: "🚀" } };
  }, []);
  return (
    <SceneFrame
      label="Notion"
      styleId="notion"
      className="flex-row border-[rgb(55_53_47/0.16)] dark:border-white/10"
      style={{ background: ld("#fff", "#191919"), color: INK, fontFamily: FONT }}
    >
      <Sidebar />
      <div ref={setColumn} className="relative flex min-w-0 flex-1 flex-col">
        <TopBar menuSlot={setMenuSlot} crumbSlot={setCrumbSlot} />
        {/* The page spans the scroller: its text column is the style's --editor-page-* tokens, and its gutters Notion's 96px (24px on a phone, with less room above the header). */}
        <div
          ref={setScroller}
          className="relative min-h-0 flex-1 overflow-y-auto [--editor-page-gutter:24px] [--editor-page-header-padding:32px] [--editor-page-icon-padding:32px] [scrollbar-width:thin] @min-[640px]:[--editor-page-gutter:96px] @min-[640px]:[--editor-page-header-padding:80px] @min-[640px]:[--editor-page-icon-padding:96px]"
        >
          {/* The room below the last block is the page's own: a click there starts a block at the end. */}
          <PageEditor.Root defaultContent={content} extension={extension}>
            <PageHeader />
            <PageEditor.Content className="pb-24" />
            <BlockHandle palette={palette} onComment={commentOnBlock(comment)} moveRows={false} lastEdited={lastEdited} />
            {/* Notion's `:` is a grid of emoji alone, three rows of twelve, found by name and keyword, in its order. */}
            <EmojiMenu columns={12} limit={36} matchBy="search" rank={NOTION_EMOJI_RANK} keywords={NOTION_EMOJI_KEYWORDS} />
            <NotionToolbar onComment={comment} />
            <CommentPopover
              open={commenting}
              onOpenChange={setCommenting}
              align="center"
              sideOffset={4}
              layout="row"
              leading={<Avatar name={lastEdited().name} size={24} color="#e16259" fontSize={11} />}
              actions={<CommentActions />}
              onSend={(view, message) => {
                const id = `comment-${++comments}`;
                if (addComment(id)(view.state, view.dispatch)) post(id, message);
              }}
            >
              <MentionMenu sections={NOTION_MENTIONS(people)} />
            </CommentPopover>
            <PageComments threads={threads} onReply={post} container={scroller} drafting={commenting} />
            <PageEditor.Controls linkSuggestions={RECENTS} mediaBreakout={false} />
            <NotionMenus people={people} />
            <Outline container={column} />
            <NotionPageMenu container={menuSlot} />
            <PageCrumb container={crumbSlot} />
          </PageEditor.Root>
        </div>
      </div>
    </SceneFrame>
  );
}

/** Before send in the comment box, as Notion's: a paperclip, and @, which opens the mention menu. */
function CommentActions() {
  const run = useCommand();
  const icon = "flex size-6 items-center justify-center rounded-[6px] text-(--editor-muted) hover:bg-(--editor-toolbar-hover)";
  return (
    <>
      <span aria-hidden className={icon}>
        <EditorIcons.attach className="size-4" />
      </span>
      <button type="button" aria-label="Mention" className={icon} onMouseDown={keepFocus()} onClick={() => run(openCompletionWith("@"))}>
        <EditorIcons.at className="size-4" />
      </button>
    </>
  );
}

function Sidebar() {
  const row = "flex h-[30px] items-center gap-2 rounded-[6px] px-2 text-[14px] font-medium";
  return (
    <nav
      aria-hidden
      className="hidden w-60 shrink-0 flex-col gap-px px-2 pt-2 @min-[880px]:flex"
      style={{ background: SIDEBAR, color: SIDEBAR_TEXT, borderRight: `1px solid ${DIVIDER}` }}
    >
      <div className="flex h-8 items-center gap-2 px-2 font-medium text-[14px]" style={{ color: INK }}>
        <span className="flex size-[22px] items-center justify-center rounded-[4px] bg-[#e16259] font-semibold text-[12px] text-white">A</span>
        <span className="truncate">Atlas</span>
        <SFChevronDown size={10} className="opacity-60" />
        <span className="ml-auto flex size-7 items-center justify-center">
          <SFSquareAndPencil size={16} />
        </span>
      </div>
      <div className={row}>
        <SFMagnifyingglass size={16} />
        Search
      </div>
      <div className={row}>
        <SFHouse size={16} />
        Home
      </div>
      <div className={row}>
        <SFTray size={16} />
        Inbox
      </div>
      <div className="mt-4 mb-px flex h-[30px] items-center px-2 font-medium text-[12px]" style={{ color: FAINT }}>
        Private
      </div>
      {PAGES.map((p) => (
        <div key={p.title} className={row} style={p.active ? { background: ld("rgb(33 27 23 / 0.05)", "rgb(255 255 255 / 0.055)"), color: INK } : undefined}>
          <span className="w-5 text-center text-[16px] leading-none">{p.icon}</span>
          <span className="truncate">{p.title}</span>
        </div>
      ))}
    </nav>
  );
}

/** The outline at the page's right edge, below the cover while the page has one. */
function Outline({ container }: { container: HTMLElement | null }) {
  const { cover } = usePageAttrs();
  return (
    <PageOutline
      container={container}
      className={`hidden @min-[880px]:block ${cover ? "top-[calc(44px+var(--editor-page-cover-height)+32px)]" : "top-[174px]"}`}
    />
  );
}

/** The top bar's page: its icon and title as the page has them, "New page" while untitled. */
function PageCrumb({ container }: { container: HTMLElement | null }) {
  const { icon } = usePageAttrs();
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

function TopBar({ menuSlot, crumbSlot }: { menuSlot: (slot: HTMLSpanElement | null) => void; crumbSlot: (slot: HTMLSpanElement | null) => void }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-1 px-3 text-[14px] leading-[1.2]">
      <span aria-hidden className="hidden h-6 items-center rounded-[4px] px-1.5 @min-[880px]:hidden @min-[480px]:flex" style={{ color: MUTED }}>
        Atlas
      </span>
      <span aria-hidden className="hidden @min-[880px]:hidden @min-[480px]:inline" style={{ color: ld("rgb(55 53 47 / 0.35)", "rgb(255 255 255 / 0.2)") }}>
        /
      </span>
      <span ref={crumbSlot} aria-hidden className="flex h-6 min-w-0 items-center gap-1.5 rounded-[4px] px-1.5" style={{ color: INK }} />
      <div className="ml-auto flex items-center gap-1">
        <span aria-hidden className="contents">
          <span className="hidden px-2 @min-[560px]:inline" style={{ color: FAINT }}>
            Edited just now
          </span>
          <span className="flex h-7 items-center rounded-[4px] px-2" style={{ color: INK }}>
            Share
          </span>
          <span className="flex size-7 items-center justify-center" style={{ color: INK }}>
            <SFStar size={16} />
          </span>
        </span>
        <span ref={menuSlot} className="contents" style={{ color: INK }} />
      </div>
    </div>
  );
}
