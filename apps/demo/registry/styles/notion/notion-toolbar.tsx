// notion's copy of registry/blocks/notion-page/notion-toolbar.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
import { Menu } from "@base-ui/react/menu";
import { clearFormatting, type Command, modeOf } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { code } from "@editor-components/extensions/code";
import { italic } from "@editor-components/extensions/italic";
import { strike } from "@editor-components/extensions/strike";
import { underline } from "@editor-components/extensions/underline";
import { linkPopover } from "@editor-components/link-popover";
import { type PickedColor, color, resolveColor } from "@editor-components/extensions/color";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { math } from "@editor-components/math";
import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type CSSProperties, createContext, type ReactElement, type ReactNode, type RefObject, useContext, useRef } from "react";
import { colorName, useSelectionColors } from "@/registry/styles/notion/color-menu";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuGroup, EditorMenuItem, EditorMenuRadioGroup, EditorMenuTrigger } from "@/registry/styles/notion/editor-menu";
import { EditorTooltip, useShortcut } from "@/registry/styles/notion/editor-tooltip";
import { BlockMenu, BubbleToolbar, commentOnSelection, useBubblePart } from "@/registry/styles/notion/formatting-toolbar";
import { openLink } from "@/registry/styles/notion/link-popover";
import { canSuggest, toggleSuggesting } from "@/registry/styles/notion/block-menu-sections";
import { EmojiPickerButton } from "@/registry/styles/notion/emoji-picker";
import { cn } from "@/lib/utils";
import { notionPalette as palette } from "@/registry/styles/notion/notion-data";

/**
 * A 32×28 button in the panel's grid, radius 6, its icon in a 20px box. Hover and the pointer's
 * press are notion.css's.
 */
const button =
  "inline-flex h-7 w-8 flex-none items-center justify-center rounded-[6px] outline-none transition-[background] duration-[20ms] ease-in focus-visible:shadow-[0_0_0_2px_var(--primary)] aria-disabled:opacity-40 data-active:text-primary hover:bg-muted text-foreground/95 data-popup-open:bg-muted aria-expanded:bg-muted active:[&:not([aria-haspopup])]:[translate:none] cn-notion-page";
const glyph = "flex size-5 items-center justify-center";
const rule = "mx-2 my-1 h-px flex-none bg-accent dark:bg-orange-50/8.5 cn-notion-page-rule";

/** A button's name and the keys its command is bound to, stacked, above it. */
function Hint({
  label,
  command,
  side = "top",
  children,
}: {
  label: string;
  command?: Command.Named | undefined;
  side?: "top" | "left" | undefined;
  children: ReactElement;
}) {
  const keys = useShortcut(command)?.keys.join("");
  return (
    <EditorTooltip
      side={side}
      label={
        <span className="block text-start">
          <b>{label}</b>
          {keys && `\n${keys}`}
        </span>
      }
    >
      {children}
    </EditorTooltip>
  );
}

const MARKS: { mark: string; name: string; hint: string; command: Command.Named; icon: ReactNode }[] = [
  { mark: "strong", name: "Bold", hint: "Bold", command: bold.toggle, icon: <EditorIcons.bold className="size-[18px]" /> },
  { mark: "em", name: "Italic", hint: "Italicize", command: italic.toggle, icon: <EditorIcons.italic className="size-[18px]" /> },
  { mark: "underline", name: "Underline", hint: "Underline", command: underline.toggle, icon: <EditorIcons.underline className="size-[19px]" /> },
  { mark: "strike", name: "Strikethrough", hint: "Strike-through", command: strike.toggle, icon: <EditorIcons.strikethrough className="size-[19px]" /> },
  { mark: "code", name: "Code", hint: "Mark as code", command: code.toggle, icon: <EditorIcons.code className="size-[19px]" /> },
];

function MarkButton({ mark }: { mark: string }) {
  const m = MARKS.find((x) => x.mark === mark);
  const has = useEditorState((state) => !!state.schema.marks[mark]);
  if (!m || !has) return null;
  return (
    <Hint label={m.hint} command={m.command}>
      <Toolbar.Mark mark={mark} aria-label={m.name} className={button}>
        <span className={glyph}>{m.icon}</span>
      </Toolbar.Mark>
    </Hint>
  );
}

/** Clear formatting stays on with text selected even when there is nothing to clear, as Notion's does. */
const unclearable = (state: EditorState) => state.selection.empty;

/** Notion's "T" for the block's type, and its "Tx" for clear format: drawn, as SF Symbols has neither. */
function TextGlyph({ clear }: { clear?: boolean | undefined }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      {clear ? <path d="M3.5 4.5h9M8 4.5V15.5M12.5 11.5l4 4.5M16.5 11.5l-4 4.5" /> : <path d="M4.5 4.5h11M10 4.5v11" />}
    </svg>
  );
}

/**
 * The panel, which its buttons' menus open beside, as Turn into's does: one under its button would
 * cover the rows below it, and Comment.
 */
const Panel = createContext<RefObject<HTMLDivElement | null> | null>(null);

/** Where a button's menu opens: beside the panel, level with its top. */
function usePanelPlacement() {
  const panel = useContext(Panel);
  return { anchor: panel ?? undefined, side: "right", align: "start", sideOffset: 4 } as const;
}

/** "More", after the equation: the marks the grid has no room for, superscript and subscript, where the editor has them. */
function MoreButton() {
  const view = useEditorView();
  const partProps = useBubblePart();
  const placement = usePanelPlacement();
  const schema = useEditorState((state) => state.schema);
  const marks = MORE.filter((m) => schema.marks[m.mark]);
  if (!marks.length) return null;
  return (
    <EditorMenu>
      <Hint label="More">
        <Toolbar.Button render={<EditorMenuTrigger />} aria-label="More formatting" className={button}>
          <span className={glyph}>
            <EditorIcons.more className="size-[18px]" />
          </span>
        </Toolbar.Button>
      </Hint>
      <EditorMenuContent {...partProps} {...placement} aria-label="More formatting">
        {marks.map((m) => (
          <EditorMenuItem key={m.mark} command={m.command} onClick={() => view && m.command(view.state, view.dispatch, view)}>
            {m.name}
          </EditorMenuItem>
        ))}
      </EditorMenuContent>
    </EditorMenu>
  );
}

const MORE: { mark: string; name: string; command: Command.Named }[] = [
  { mark: "superscript", name: "Superscript", command: superscript.toggle },
  { mark: "subscript", name: "Subscript", command: subscript.toggle },
];

const DEFAULT = "default";
const name = (value: string) => color.paletteLabel(palette, value);
const NAMES = Object.keys(palette);
/** A swatch's 1px inner ring, tinted by its color, light and dark, as measured in Notion. */
const RING = "light-dark(rgb(28 19 1 / 0.11), rgb(255 255 235 / 0.1))";
const RINGS: Record<string, string> = {
  brown: "light-dark(rgb(127 51 0 / 0.157), rgb(255 177 129 / 0.192))",
  orange: "light-dark(rgb(196 88 0 / 0.204), rgb(255 147 75 / 0.28))",
  yellow: "light-dark(rgb(209 156 0 / 0.282), rgb(255 205 75 / 0.24))",
  green: "light-dark(rgb(0 96 38 / 0.157), rgb(108 255 172 / 0.157))",
  blue: "light-dark(rgb(0 118 217 / 0.204), rgb(67 155 255 / 0.24))",
  purple: "light-dark(rgb(92 0 163 / 0.14), rgb(200 125 255 / 0.2))",
  pink: "light-dark(rgb(183 0 78 / 0.153), rgb(255 103 177 / 0.23))",
  red: "light-dark(rgb(206 24 0 / 0.165), rgb(255 104 92 / 0.24))",
};
const ringOf = (color?: string) => (color && color !== DEFAULT ? (RINGS[color] ?? RING) : RING);

/** A swatch's colors: an `A` in the text color over the background, ringed by the background's (or else the text's) tint. */
function swatchStyle(text: string | undefined, background: string | undefined): CSSProperties & { "--ring": string } {
  return {
    "--ring": ringOf(background ?? text),
    color: text ? resolveColor(text, "color") : undefined,
    background: background ? resolveColor(background, "background") : undefined,
  };
}

/** A 30px cell with its 26px swatch: an `A` in the color, or a square of the background. */
function SwatchFace({ text, background }: { text?: string | undefined; background?: string | undefined }) {
  return (
    <span
      aria-hidden
      className="flex size-[26px] items-center justify-center rounded-[6px] font-medium text-[16px] shadow-[inset_0_0_0_1px_var(--ring)] group-data-checked/swatch:shadow-[inset_0_0_0_2px_var(--foreground)] dark:group-data-checked/swatch:shadow-[inset_0_0_0_2px_--alpha(var(--foreground)/32%)]"
      style={swatchStyle(text && text !== DEFAULT ? text : undefined, background && background !== DEFAULT ? background : undefined)}
    >
      {text && "A"}
    </span>
  );
}

const cell = "group/swatch flex size-[30px] items-center justify-center rounded-[6px] outline-none data-highlighted:bg-accent cn-notion-page-cell";

function Swatch({ value, label, text, background }: { value: string; label: string; text?: string | undefined; background?: string | undefined }) {
  return (
    <Menu.RadioItem value={value} closeOnClick aria-label={label} className={cell}>
      <SwatchFace text={text} background={background} />
    </Menu.RadioItem>
  );
}

/** A heading 10px under the last row (or the top), its swatches 22px under its top; 13px under the last group. */
function SwatchGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <EditorMenuGroup className="px-3 pt-2.5 pb-[5px] last:pb-[13px]">
      <Menu.GroupLabel className="mb-[7.6px] h-[14.4px] font-medium text-[12px] leading-[14.4px] text-foreground/66 cn-notion-page-group">
        {label}
      </Menu.GroupLabel>
      {children}
    </EditorMenuGroup>
  );
}

const grid = "grid grid-cols-[repeat(5,30px)] gap-1";

/** "Recently used": the colors picked last, once there are any. */
function RecentSwatches({ recent, onPick }: { recent: readonly PickedColor[]; onPick: (color: PickedColor) => void }) {
  if (!recent.length) return null;
  return (
    <SwatchGroup label="Recently used">
      <div className={grid}>
        {recent.map((color) => (
          <Menu.Item key={`${color.kind}-${color.color}`} closeOnClick aria-label={colorName(color, palette)} className={cell} onClick={() => onPick(color)}>
            {color.kind === "color" ? <SwatchFace text={color.color ?? DEFAULT} /> : <SwatchFace background={color.color ?? DEFAULT} />}
          </Menu.Item>
        ))}
      </div>
    </SwatchGroup>
  );
}

/** "Text color": the selection's color as an `A` in a box, opening "Recently used" (once a color is), then text colors and backgrounds. */
function ColorButton() {
  const view = useEditorView();
  const partProps = useBubblePart();
  const has = useEditorState((state) => !!state.schema.marks.color);
  const { text, background } = useSelectionColors();
  const recent = useEditorState(color.recentOf);
  const placement = usePanelPlacement();
  if (!has) return null;
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  const pick = (picked: PickedColor) => {
    run(color.remember(picked));
    run(picked.kind === "color" ? color.set(picked.color) : color.setBackground(picked.color));
  };
  const current = [text && name(text), background && `${name(background)} background`].filter(Boolean).join(", ");
  return (
    <EditorMenu>
      <Hint label="Text color">
        <Toolbar.Button render={<EditorMenuTrigger />} aria-label={current ? `Color: ${current}` : "Color"} className={button}>
          <span
            aria-hidden
            className="flex size-5 items-center justify-center rounded-[6px] font-medium text-[12px] shadow-[inset_0_0_0_1px_var(--ring)]"
            style={swatchStyle(text ?? undefined, background ?? undefined)}
          >
            A
          </span>
        </Toolbar.Button>
      </Hint>
      <EditorMenuContent {...partProps} {...placement} aria-label="Color" className="w-[190px] min-w-0 p-0 rounded-[10px] cn-notion-color-menu">
        <RecentSwatches recent={recent} onPick={pick} />
        <SwatchGroup label="Text color">
          <EditorMenuRadioGroup
            className={grid}
            value={text ?? DEFAULT}
            onValueChange={(v: string) => pick({ kind: "color", color: v === DEFAULT ? null : v })}
          >
            <Swatch value={DEFAULT} label="Default" text={DEFAULT} />
            {NAMES.map((c) => (
              <Swatch key={c} value={c} label={name(c)} text={c} />
            ))}
          </EditorMenuRadioGroup>
        </SwatchGroup>
        <SwatchGroup label="Background color">
          <EditorMenuRadioGroup
            className={grid}
            value={background ?? DEFAULT}
            onValueChange={(v: string) => pick({ kind: "background", color: v === DEFAULT ? null : v })}
          >
            <Swatch value={DEFAULT} label="Default background" background={DEFAULT} />
            {NAMES.map((c) => (
              <Swatch key={c} value={c} label={`${name(c)} background`} background={c} />
            ))}
          </EditorMenuRadioGroup>
        </SwatchGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

function LinkButton() {
  const view = useEditorView();
  const has = useEditorState((state) => !!state.schema.marks.link);
  if (!has) return null;
  return (
    <Hint label="Add link" command={linkPopover.edit}>
      <Toolbar.Button
        aria-label="Link"
        className={button}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The link field takes focus, so the text doesn't get it back.
          e.preventDefault();
          if (view) openLink(view);
        }}
      >
        <span className={glyph}>
          <EditorIcons.link className="size-[18px]" />
        </span>
      </Toolbar.Button>
    </Hint>
  );
}

function EquationButton() {
  const has = useEditorState((state) => !!state.schema.nodes.math_inline);
  if (!has) return null;
  return (
    <Hint label="Mark as equation" command={math.insertInline}>
      <Toolbar.Button aria-label="Equation" className={button} command={math.insertInline}>
        <span className={glyph}>
          <EditorIcons.mathInline className="size-[19px]" />
        </span>
      </Toolbar.Button>
    </Hint>
  );
}

const row =
  "flex h-7 w-full items-center gap-2 rounded-[6px] pe-2 ps-1.5 text-[14px] text-popover-foreground leading-[16.8px] outline-none transition-[background] duration-[20ms] ease-in focus-visible:shadow-[0_0_0_2px_var(--primary)] hover:bg-muted data-popup-open:bg-muted cn-notion-page-row";

/** "Comment", under the grid, as Notion's: for the selection, as ⌘⇧M is. */
function CommentRow({ onComment }: { onComment: (view: EditorView) => void }) {
  const view = useEditorView();
  return (
    <Hint label="Comment" command={commentOnSelection} side="left">
      <Toolbar.Button
        aria-label="Comment"
        className={cn(row, "w-auto min-w-0 flex-1")}
        command={(state) => !state.selection.empty}
        onClick={(e) => {
          // The comment box takes focus, so the text doesn't get it back.
          e.preventDefault();
          if (view) onComment(view);
        }}
      >
        <span className={glyph}>
          <EditorIcons.comment className="size-[18px]" />
        </span>
        <span className="flex-1 text-start">Comment</span>
      </Toolbar.Button>
    </Hint>
  );
}

/** A reaction to the selection: an emoji, picked, that starts a comment on it. */
function ReactButton({ onReact }: { onReact: (view: EditorView, emoji: string) => void }) {
  const partProps = useBubblePart();
  return (
    <Hint label="Add reaction">
      <EmojiPickerButton
        aria-label="Add reaction"
        side="bottom"
        align="end"
        partProps={partProps}
        render={<Toolbar.Button className={cn(button, "w-7")} command={(state) => !state.selection.empty} />}
        onSelect={(selection, view) => onReact(view, selection.emoji)}
      >
        <span className={glyph}>
          <EditorIcons.emoji className="size-[18px]" />
        </span>
      </EmojiPickerButton>
    </Hint>
  );
}

/** Suggest edits: the edits from here on are suggestions, until it is pressed again (⌘⇧⌥X). */
function SuggestButton() {
  const on = useEditorState((state) => modeOf(state) === "suggest");
  const shown = useEditorState(canSuggest);
  if (!shown) return null;
  return (
    <Hint label="Suggest edits">
      <Toolbar.Button aria-label="Suggest edits" aria-pressed={on} data-active={on || undefined} className={cn(button, "w-7")} command={toggleSuggesting}>
        <span className={glyph}>
          <EditorIcons.suggest className="size-[18px]" />
        </span>
      </Toolbar.Button>
    </Hint>
  );
}

/**
 * The panel by the selection: "Turn into" on top, then a grid of text color, bold, italic,
 * underline, clear formatting, link, strikethrough, code, equation and more, and Comment with `onComment`,
 * a reaction with `onReact` and Suggest edits beside it where the editor records suggestions. Its AI
 * rows (Notion's skills and "Edit with AI") are left out.
 * It opens after the selection, below where it ends, as Notion's does however wide the page. Alt+F10 from the text moves into it,
 * the arrows move along it, Escape goes back.
 */
export function NotionToolbar({
  className,
  onComment,
  onReact,
  ...props
}: Omit<ComponentProps<typeof BubbleToolbar>, "children" | "placement"> & {
  /** Reacts to the selection with an emoji, from the smiley beside Comment: start a comment with it. */
  onReact?: ((view: EditorView, emoji: string) => void) | undefined;
}) {
  const say = usePhrase();
  const panel = useRef<HTMLDivElement>(null);
  return (
    <BubbleToolbar
      ref={panel}
      placement="after"
      orientation="vertical"
      className={cn("w-[192px] flex-col items-stretch gap-0", className)}
      onComment={onComment}
      {...props}
    >
      <Panel.Provider value={panel}>
        <BlockMenu
          label="Turn into"
          side="right"
          sideOffset={0}
          tooltip={false}
          className={row}
          contentClassName="cn-notion-turn-into w-[220px] min-w-0"
          chevron={<EditorIcons.chevronRight aria-hidden className="size-[10px] me-[3px] flex-none text-foreground/55 dark:text-foreground/67.5" />}
          trigger={(current) => (
            <>
              {/* The block's own icon, as its row in the menu has it; the T for text. */}
              <span className={glyph}>{current?.icon && current.type.id !== "text" ? <current.icon aria-hidden className="size-5" /> : <TextGlyph />}</span>
              {/* Notion names a paragraph "Normal Text" here, and "Text" in the menu. */}
              <span className="min-w-0 flex-1 truncate text-start">{current && current.type.id !== "text" ? current.label : say("Normal Text")}</span>
            </>
          )}
        />
        <Toolbar.Separator orientation="horizontal" className={rule} />
        <Toolbar.Group aria-label="Text style" className="grid grid-cols-[repeat(5,32px)] gap-1">
          <ColorButton />
          <MarkButton mark="strong" />
          <MarkButton mark="em" />
          <MarkButton mark="underline" />
          <Hint label={say("Clear formatting")}>
            <Toolbar.Button aria-label={say("Clear formatting")} className={cn(button, "w-7")} command={clearFormatting} disabled={unclearable}>
              <span className={glyph}>
                <TextGlyph clear />
              </span>
            </Toolbar.Button>
          </Hint>
          <LinkButton />
          <MarkButton mark="strike" />
          <MarkButton mark="code" />
          <EquationButton />
          <MoreButton />
        </Toolbar.Group>
        {onComment && (
          <>
            <Toolbar.Separator orientation="horizontal" className={rule} />
            <div className="flex items-center gap-1">
              <CommentRow onComment={onComment} />
              {onReact && <ReactButton onReact={onReact} />}
              <SuggestButton />
            </div>
          </>
        )}
      </Panel.Provider>
    </BubbleToolbar>
  );
}
