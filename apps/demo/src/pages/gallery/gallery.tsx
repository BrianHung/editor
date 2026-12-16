import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import { TextSelection, type Transaction } from "prosemirror-state";
import * as React from "react";
import { ClientOnly, CodeBlock, CopyButton, type Lang, Tabs } from "@/components/showcase";
// Relative: the docs site has its own showcase, and shares this.
import { BlockCode, InstallCommand } from "../../components/block-code";
import { SceneBoundary } from "../../components/scene-boundary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { BubbleToolbar, FormattingToolbar } from "@/components/ui/formatting-toolbar";
import { SlashMenu } from "@/components/ui/slash-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { defineMessage, MessageComposer } from "@/components/message-composer";
import { MenuPlacement } from "@/components/ui/autocomplete-menu";
import { openLink } from "@/components/ui/link-popover";
import { definePage, PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { StylePortal } from "@/components/ui/style-portal";
import {
  type BlockFile,
  blockFiles,
  installCommand,
  registryFiles,
  STYLES,
  type Style,
  type StyleComposerProps,
  type StyleId,
  styleById,
  styleSheet,
} from "@/styles";
import { PALETTES, SceneFlush, StyleEmoji } from "@/styles/kit";
import { cn } from "@/lib/utils";

function GalleryCard({
  title,
  description,
  files,
  appStyle,
  children,
  className,
  previewClassName,
}: {
  title?: string | undefined;
  description?: string | undefined;
  /** What View Code shows: the registry item's files, or a stylesheet. */
  files: readonly BlockFile[];
  appStyle?: Style | undefined;
  children: React.ReactNode;
  className?: string | undefined;
  previewClassName?: string | undefined;
}) {
  const [open, setOpen] = React.useState(false);
  // Menus opened in a card stay in it, rather than over the cards around it.
  const [preview, setPreview] = React.useState<HTMLElement | null>(null);
  const only = files.length === 1 ? files[0] : undefined;
  return (
    <Card className={cn("min-w-0 gap-0 overflow-hidden bg-background", title ? "pt-5" : "pt-0", className)}>
      {title ? (
        <CardHeader className="px-5">
          <CardTitle className="text-[15px] font-semibold tracking-tight">
            <h2>{title}</h2>
          </CardTitle>
          <CardDescription className="text-[13px]">{description}</CardDescription>
        </CardHeader>
      ) : null}
      <CardContent
        ref={setPreview}
        data-style={appStyle?.id}
        className={cn("flex min-h-[300px] flex-1 flex-col justify-center p-6", appStyle && `style-${appStyle.id}`, previewClassName)}
        style={appStyle ? { color: appStyle.surface.color } : undefined}
      >
        <ClientOnly>
          <SceneBoundary>
            <MenuPlacement collisionBoundary={preview}>
              {appStyle ? (
                <StylePortal style={appStyle.id} palette={PALETTES[appStyle.id]}>
                  <StyleEmoji styleId={appStyle.id}>{children}</StyleEmoji>
                </StylePortal>
              ) : (
                children
              )}
            </MenuPlacement>
          </SceneBoundary>
        </ClientOnly>
      </CardContent>
      <CardFooter className="gap-2 border-t px-3 py-2">
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="text-[13px] text-muted-foreground aria-expanded:text-foreground max-sm:h-10"
        >
          {open ? "Hide Code" : "View Code"}
        </Button>
        <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
          {files[0]?.name}
          {files.length > 1 ? ` and ${files.length - 1} more` : null}
        </span>
        {only ? <CopyButton text={only.code} /> : null}
      </CardFooter>
      {open && !only ? <BlockCode files={files} /> : null}
      {open && only ? (
        <div className="max-h-[420px] overflow-auto border-t border-border bg-code">
          <CodeBlock code={only.code} lang={only.lang} />
        </div>
      ) : null}
    </Card>
  );
}

/** What the scenes below are: the block's name and what it recreates, and the command that adds it. */
function BlockHeader({ appStyle }: { appStyle: Style }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3 md:col-span-2 xl:col-span-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="font-mono font-semibold text-[15px] tracking-tight">{appStyle.block}</h2>
        <p className="text-[13px] text-muted-foreground">{BLOCK_DESCRIPTIONS[appStyle.block]}</p>
      </div>
      <InstallCommand command={installCommand(appStyle.block)} className="w-full max-w-md" />
    </div>
  );
}

const BLOCK_DESCRIPTIONS: Record<Style["block"], string> = {
  "notion-page": "Notion's page: its / and @ menus, toolbar, comments in the margin, outline and page menu.",
  "linear-issue": "Linear's issue: its description's / and @ menus, toolbar and keys, and the comment box.",
  "slack-composer": "Slack's message box: @, # and / lists, formatting behind Aa, the link dialog, and Enter that sends.",
  "chatgpt-composer": "ChatGPT's message box: @ tools, / commands, the + menu, the model's effort, and long pastes as files.",
  "claude-composer": "Claude's message box: / commands and skills, @ artifacts, the + menu, and the model and mode under it.",
};

/** A scene, the block in its app's window, with View Code for every file of the block. */
function BlockCard({ appStyle, children }: { appStyle: Style; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const files = React.useMemo(() => blockFiles(appStyle.block), [appStyle.block]);
  // Menus opened in a card stay in it, rather than over the cards around it.
  const [preview, setPreview] = React.useState<HTMLElement | null>(null);
  return (
    <Card className="min-w-0 gap-0 overflow-hidden bg-background pt-0 md:col-span-2 xl:col-span-3">
      <CardContent ref={setPreview} className="flex min-h-[300px] flex-1 flex-col justify-center overflow-x-auto p-0">
        <ClientOnly>
          <SceneBoundary>
            <MenuPlacement collisionBoundary={preview}>{children}</MenuPlacement>
          </SceneBoundary>
        </ClientOnly>
      </CardContent>
      <CardFooter className="gap-2 border-t px-3 py-2">
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="text-[13px] text-muted-foreground aria-expanded:text-foreground max-sm:h-10"
        >
          {open ? "Hide Code" : "View Code"}
        </Button>
        <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
          {files.length} files in components/, from @editor/{appStyle.block}
        </span>
      </CardFooter>
      {open ? <BlockCode files={files} /> : null}
    </Card>
  );
}

/** Types `text` at the end of the document once the editor mounts, so a menu shows open. */
function TypeOnMount({ text }: { text: string }) {
  const view = useEditorView();
  const atEnd = useEditorState((state) => state.selection.empty && state.selection.head === TextSelection.atEnd(state.doc).head);
  // Once per editor, though Strict Mode runs effects twice.
  const typed = React.useRef<unknown>(null);
  React.useEffect(() => {
    if (!view || typed.current === view) return;
    // The cursor moves first and the text comes once it has, as typing: autocomplete opens only
    // for text typed where the cursor already was.
    // After React's commit: a dispatch now would flush a render inside this one.
    const later = (tr: () => Transaction) => queueMicrotask(() => !view.isDestroyed && view.dispatch(tr()));
    if (!atEnd) return later(() => view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    typed.current = view;
    later(() => view.state.tr.insertText(text));
  }, [view, atEnd, text]);
  return null;
}

const page = definePage();
const flatPage = definePage({ lists: "flat" });

/** The `@` menu with what the style's own lists: users and issues, people and pages. */
function StyleMentions({ appStyle }: { appStyle: Style }) {
  return appStyle.mentions ? <MentionMenu sections={appStyle.mentions} /> : <MentionMenu sections={[{ items: people }]} />;
}

const SAMPLES = {
  page: "<h2>Launch plan</h2><p>Type <code>/</code> for blocks, <code>@</code> to mention someone, or select text for the toolbar.</p><ul><li><p>Write the one-pager</p></li><li><p>Ship the gallery</p></li></ul><p></p>",
  slash: "<p>Pick a block, or keep typing to filter.</p><p></p>",
  lists:
    '<ul><li><p>Bullets</p><ul><li><p>a level in</p><ul><li><p>and another</p></li></ul></li></ul></li></ul><ol><li><p>Numbers</p><ol><li><p>a level in</p><ol><li><p>and another</p></li></ol></li></ol></li></ol><ul><li><input type="checkbox" checked><p>A to-do, done</p></li><li><input type="checkbox"><p>One still to do</p></li></ul><p></p>',
  toolbar: "<p>Select some of this text, then press <strong>Bold</strong>, <em>Italic</em>, <s>Strikethrough</s> or <code>Code</code>.</p>",
};

const placeholder = (appStyle: Style) => appStyle.placeholder ?? "How can I help you today?";

const tabFromHash = (): StyleId => {
  const id = location.hash.slice(1);
  return (STYLES.find((l) => l.id === id) ?? STYLES[0]).id;
};
const onHashChange = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};

export function GalleryPage() {
  // The URL's tab, read before the first paint; a page rendered ahead (the docs site's) has no hash,
  // so it shows the first and hydrates to the URL's.
  const styleId = React.useSyncExternalStore(onHashChange, tabFromHash, () => STYLES[0].id);
  const appStyle = styleById(styleId);
  // The underline moves only when a tab is picked, not as the page takes the URL's.
  const [picked, setPicked] = React.useState(false);
  const select = (id: StyleId) => {
    setPicked(true);
    location.replace(`#${id}`);
  };
  const [sent, setSent] = React.useState<string[]>([]);
  const Composer = appStyle.Composer ?? PlainComposer;

  return (
    <div className="flex flex-col gap-8">
      <Tabs
        label="Style"
        value={styleId}
        onChange={select}
        items={STYLES.map((l) => ({ value: l.id, label: l.label }))}
        className={picked ? undefined : "*:after:transition-none"}
      />
      <div key={appStyle.id} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <BlockHeader appStyle={appStyle} />
        {(appStyle.chat ? (["home", "chat"] as const) : (["home"] as const)).map((view) => (
          <BlockCard key={view} appStyle={appStyle}>
            <SceneFlush.Provider value>
              <appStyle.Scene view={view} />
            </SceneFlush.Provider>
          </BlockCard>
        ))}
        <GalleryCard
          title="Page editor"
          description="The text, a / menu, a toolbar over the selection, tables and equations."
          files={registryFiles("page-editor")}
          appStyle={appStyle}
          className="md:row-span-2"
          previewClassName="justify-start pl-14 md:min-h-[520px]"
        >
          <PageEditor.Root defaultContent={SAMPLES.page}>
            <PageEditor.Content aria-label={`${appStyle.label} page editor`} />
            <SlashMenu />
            <StyleMentions appStyle={appStyle} />
            <BlockHandle />
            <EmojiMenu />
            <BubbleToolbar onLink={openLink} />
            <PageEditor.Controls />
          </PageEditor.Root>
        </GalleryCard>
        <GalleryCard
          title="Lists"
          description="Nested lists above, and flat lists below: an item of any kind, holding any blocks."
          files={registryFiles("page-editor")}
          appStyle={appStyle}
          previewClassName="justify-start gap-6 pl-14"
        >
          <PageEditor defaultContent={SAMPLES.lists} aria-label={`${appStyle.label} nested lists`} />
          <PageEditor extension={flatPage} defaultContent={SAMPLES.lists} aria-label={`${appStyle.label} flat lists`} />
        </GalleryCard>
        <GalleryCard
          title="Message composer"
          description="Enter sends, Shift+Enter breaks the line."
          files={registryFiles("message-composer")}
          appStyle={appStyle}
          previewClassName="justify-end gap-3"
        >
          {sent.map((text, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: sent messages only append
            <p key={i} className="whitespace-pre-wrap text-[15px]">
              {text}
            </p>
          ))}
          <Composer placeholder={placeholder(appStyle)} onSend={({ text }) => setSent((s) => [...s, text])}>
            {/* A style's own composer has its own `@`. */}
            {!appStyle.Composer && <StyleMentions appStyle={appStyle} />}
          </Composer>
        </GalleryCard>
        <GalleryCard
          title="Formatting toolbar"
          description="Mark buttons, as a row or floating over the selection."
          files={registryFiles("formatting-toolbar")}
          appStyle={appStyle}
        >
          <Editor.Root extension={page} defaultContent={SAMPLES.toolbar}>
            <FormattingToolbar className="mb-3 w-fit rounded-editor-menu border border-editor-menu-border bg-editor-menu-background py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) shadow-editor-menu" />
            <Editor.Content aria-label={`${appStyle.label} formatting sample`} />
          </Editor.Root>
        </GalleryCard>
        <GalleryCard
          title="Slash menu"
          description="Blocks to insert, filtered as you type after /."
          files={registryFiles("slash-menu")}
          appStyle={appStyle}
          previewClassName="justify-start pb-[340px] pl-14"
        >
          <PageEditor defaultContent={SAMPLES.slash} aria-label={`${appStyle.label} slash menu sample`}>
            <TypeOnMount text="/" />
          </PageEditor>
        </GalleryCard>
        <GalleryCard
          title="Mention menu"
          description="People, pages, issues and more, filtered as you type after @."
          files={registryFiles("mention-menu")}
          appStyle={appStyle}
          previewClassName="justify-end pt-[220px]"
        >
          <Composer placeholder={placeholder(appStyle)} onSend={() => {}}>
            {!appStyle.Composer && <StyleMentions appStyle={appStyle} />}
            <TypeOnMount text="@" />
          </Composer>
        </GalleryCard>
        <GalleryCard
          title="Tokens"
          description="The style itself: Editor Components' tokens on an ancestor."
          files={[{ name: `@editor-components/react/styles/${appStyle.id}.css`, code: styleSheet(appStyle.id), lang: "css" }]}
          appStyle={appStyle}
          className="md:col-span-2 xl:col-span-3"
          previewClassName="min-h-0 text-[14px]"
        >
          <p>
            {`.style-${appStyle.id}`}, from <code>{`@editor-components/react/styles/${appStyle.id}.css`}</code>, sets <code>--editor-font</code>,{" "}
            <code>--editor-menu-*</code>, <code>--editor-composer-*</code> and the rest, light and dark. Every surface above is the same component under it.
          </p>
        </GalleryCard>
      </div>
    </div>
  );
}

/** The message box of a style that has none of its own: the text, and send under it. */
function PlainComposer({ children, ...props }: StyleComposerProps) {
  const [message] = React.useState(() => union(defineComposer(), defineMessage()));
  return (
    <Editor.Root extension={message}>
      <MessageComposer {...props}>
        <MessageComposer.Content />
        <MessageComposer.Footer>
          <MessageComposer.Start />
          <MessageComposer.End>
            <MessageComposer.Send />
          </MessageComposer.End>
        </MessageComposer.Footer>
        {children}
      </MessageComposer>
    </Editor.Root>
  );
}
