import { Menu } from "@base-ui/react/menu";
import { clearFormatting, type Command } from "@editor-components/core";
import { toggleBold } from "@editor-components/extensions/bold";
import { toggleCode } from "@editor-components/extensions/code";
import { toggleItalic } from "@editor-components/extensions/italic";
import { toggleStrike } from "@editor-components/extensions/strike";
import { toggleUnderline } from "@editor-components/extensions/underline";
import { editLink } from "@editor-components/link-popover";
import { type PickedColor, recentColorsOf, rememberColor, setBackground, setColor, resolveColor, paletteLabel } from "@editor-components/extensions/color";
import { toggleSubscript } from "@editor-components/extensions/subscript";
import { toggleSuperscript } from "@editor-components/extensions/superscript";
import { insertMathInline } from "@editor-components/math";
import { useEditorState, useEditorView } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ComponentProps, CSSProperties, ReactElement, ReactNode } from "react";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { colorName, useSelectionColors } from "@/components/ui/color-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuTrigger,
  useMenuFocus,
} from "@/components/ui/editor-menu";
import { EditorTooltip, useShortcut } from "@/components/ui/editor-tooltip";
import { BlockMenu, BubbleToolbar, commentOnSelection, useBubblePart } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/ui/link-popover";
import { cn } from "@/lib/utils";
import { notionPalette as palette } from "./notion-data";

/**
 * A 32×28 button in the panel's grid, radius 6, its icon in a 20px box. Hover and the pointer's
 * press come from the --editor-toolbar-* tokens the style sets on the panel.
 */
const button =
  "inline-flex h-7 w-8 flex-none items-center justify-center rounded-[6px] text-editor-toolbar-foreground outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:shadow-[0_0_0_2px_var(--notion-focus-ring)] aria-disabled:opacity-40 data-active:text-editor-toolbar-active data-popup-open:bg-editor-toolbar-hover";
const glyph = "flex size-5 items-center justify-center";
const rule = "mx-2 my-1 h-px flex-none bg-editor-toolbar-border";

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
        <span className="block text-left">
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
  { mark: "strong", name: "Bold", hint: "Bold", command: toggleBold, icon: <EditorIcons.bold className="size-[18px]" /> },
  { mark: "em", name: "Italic", hint: "Italicize", command: toggleItalic, icon: <EditorIcons.italic className="size-[18px]" /> },
  { mark: "underline", name: "Underline", hint: "Underline", command: toggleUnderline, icon: <EditorIcons.underline className="size-[19px]" /> },
  { mark: "strike", name: "Strikethrough", hint: "Strike-through", command: toggleStrike, icon: <EditorIcons.strikethrough className="size-[19px]" /> },
  { mark: "code", name: "Code", hint: "Mark as code", command: toggleCode, icon: <EditorIcons.code className="size-[19px]" /> },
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

/** Clear format stays on with text selected even when there is nothing to clear, as Notion's does. */
const clearable = (state: EditorState) => !state.selection.empty;

/** Notion's "T" for the block's type, and its "Tx" for clear format: drawn, as SF Symbols has neither. */
function TextGlyph({ clear }: { clear?: boolean | undefined }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      {clear ? <path d="M3.5 4.5h9M8 4.5V15.5M12.5 11.5l4 4.5M16.5 11.5l-4 4.5" /> : <path d="M4.5 4.5h11M10 4.5v11" />}
    </svg>
  );
}

/** "More", after the equation: the marks the grid has no room for, superscript and subscript, where the editor has them. */
function MoreButton() {
  const view = useEditorView();
  const partProps = useBubblePart();
  const focus = useMenuFocus();
  const schema = useEditorState((state) => state.schema);
  const marks = MORE.filter((m) => schema.marks[m.mark]);
  if (!marks.length) return null;
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
      <Hint label="More">
        <Toolbar.Button render={<EditorMenuTrigger />} aria-label="More formatting" className={button}>
          <span className={glyph}>
            <EditorIcons.more className="size-[18px]" />
          </span>
        </Toolbar.Button>
      </Hint>
      <EditorMenuContent {...partProps} aria-label="More formatting" sideOffset={4} initialFocus={focus.initialFocus} finalFocus={focus.finalFocus}>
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
  { mark: "superscript", name: "Superscript", command: toggleSuperscript },
  { mark: "subscript", name: "Subscript", command: toggleSubscript },
];

const DEFAULT = "default";
const name = (color: string) => paletteLabel(palette, color);
const NAMES = Object.keys(palette);
/** A swatch's 1px inner ring, tinted by its color (--editor-swatch-ring-<color>). */
const ringOf = (color?: string) => (color && color !== DEFAULT ? `var(--editor-swatch-ring-${color}, var(--editor-swatch-ring))` : "var(--editor-swatch-ring)");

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
      className="flex size-[26px] items-center justify-center rounded-[6px] font-medium text-[16px] shadow-[inset_0_0_0_1px_var(--ring)] group-data-checked/swatch:shadow-[inset_0_0_0_2px_var(--notion-swatch-checked-ring)]"
      style={swatchStyle(text && text !== DEFAULT ? text : undefined, background && background !== DEFAULT ? background : undefined)}
    >
      {text && "A"}
    </span>
  );
}

const cell = "group/swatch flex size-[30px] items-center justify-center rounded-[6px] outline-none data-highlighted:bg-editor-menu-highlight";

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
      <Menu.GroupLabel className="mb-[7.6px] h-[14.4px] font-medium text-(--editor-menu-group-label-color) text-[12px] leading-[14.4px]">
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
  const recent = useEditorState(recentColorsOf);
  const focus = useMenuFocus();
  if (!has) return null;
  const run = (command: Command) => {
    if (view) command(view.state, view.dispatch, view);
  };
  const pick = (color: PickedColor) => {
    run(rememberColor(color));
    run(color.kind === "color" ? setColor(color.color) : setBackground(color.color));
  };
  const current = [text && name(text), background && `${name(background)} background`].filter(Boolean).join(", ");
  return (
    <EditorMenu onOpenChange={focus.onOpenChange}>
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
      <EditorMenuContent
        {...partProps}
        aria-label="Color"
        sideOffset={4}
        className="w-[190px] min-w-0 p-0 [--editor-menu-radius:10px]"
        initialFocus={focus.initialFocus}
        finalFocus={focus.finalFocus}
      >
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
    <Hint label="Add link" command={editLink}>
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
    <Hint label="Mark as equation" command={insertMathInline}>
      <Toolbar.Button aria-label="Equation" className={button} command={insertMathInline}>
        <span className={glyph}>
          <EditorIcons.mathInline className="size-[19px]" />
        </span>
      </Toolbar.Button>
    </Hint>
  );
}

const row =
  "flex h-7 w-full items-center gap-2 rounded-[6px] pr-2 pl-1.5 text-[14px] text-editor-menu-foreground leading-[16.8px] outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:shadow-[0_0_0_2px_var(--notion-focus-ring)] data-popup-open:bg-editor-toolbar-hover";

/** "Comment", a row under the grid, as Notion's: for the selection, as ⌘⇧M is. */
function CommentRow({ onComment }: { onComment: (view: EditorView) => void }) {
  const view = useEditorView();
  return (
    <Hint label="Comment" command={commentOnSelection} side="left">
      <Toolbar.Button
        aria-label="Comment"
        className={row}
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
        <span className="flex-1 text-left">Comment</span>
      </Toolbar.Button>
    </Hint>
  );
}

/**
 * The panel by the selection: "Turn into" on top, then a grid of text color, bold, italic,
 * underline, clear format, link, strikethrough, code, equation and more, and Comment with `onComment`.
 * It opens after the selection, below where it ends, as Notion's does however wide the page. Alt+F10 from the text moves into it,
 * the arrows move along it, Escape goes back.
 */
export function NotionToolbar({ className, onComment, ...props }: Omit<ComponentProps<typeof BubbleToolbar>, "children" | "placement">) {
  return (
    <BubbleToolbar placement="after" className={cn("w-[192px] flex-col items-stretch gap-0", className)} onComment={onComment} {...props}>
      <BlockMenu
        label="Turn into"
        side="right"
        sideOffset={0}
        tooltip={false}
        className={row}
        contentClassName="w-[220px] min-w-0 [--editor-menu-item-height:28px] [--editor-menu-item-padding-x:8px] [--editor-menu-item-radius:6px] [--editor-menu-item-gap:8px]"
        chevron={<SFChevronRight aria-hidden size={10} className="mr-[3px] flex-none text-(--notion-toolbar-muted)" />}
        trigger={(current) => (
          <>
            {/* The block's own icon, as its row in the menu has it; the T for text. */}
            <span className={glyph}>{current?.icon && current.type.id !== "text" ? <current.icon aria-hidden className="size-5" /> : <TextGlyph />}</span>
            <span className="min-w-0 flex-1 truncate text-left">{current?.type.id === "text" || !current ? "Normal Text" : current.label}</span>
          </>
        )}
      />
      <Toolbar.Separator orientation="horizontal" className={rule} />
      <Toolbar.Group aria-label="Text style" className="grid grid-cols-[repeat(5,32px)] gap-1">
        <ColorButton />
        <MarkButton mark="strong" />
        <MarkButton mark="em" />
        <MarkButton mark="underline" />
        <Hint label="Clear format">
          <Toolbar.Button aria-label="Clear format" className={cn(button, "w-7")} command={clearFormatting} enabled={clearable}>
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
          <CommentRow onComment={onComment} />
        </>
      )}
    </BubbleToolbar>
  );
}
