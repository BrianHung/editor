import { Menu } from "@base-ui/react/menu";
import { COLORS, setHighlight, setTextColor } from "@editor-components/extensions/color";
import { insertMathInline } from "@editor-components/math";
import { useEditorState, useEditorView } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import type { Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type CSSProperties, type ReactElement, type ReactNode, useRef } from "react";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { colorName, type PickedColor, rememberColor, useRecentColors, useSelectionColors } from "@/components/ui/color-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuGroup, EditorMenuRadioGroup, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { BlockMenu, BubbleToolbar, type Choice, TOGGLE_HEADINGS, useBubblePart } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/page-editor";
import type { SlashItem } from "@/components/ui/slash-menu";

/**
 * A 32×28 button in the panel's grid, radius 6, its icon in a 20px box. Hover and the pointer's
 * press come from the --editor-toolbar-* tokens the style sets on the panel.
 */
const button =
  "inline-flex h-7 w-8 flex-none items-center justify-center rounded-[6px] text-editor-toolbar-foreground outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:shadow-[0_0_0_2px_#2383e2] aria-disabled:opacity-40 data-active:text-editor-toolbar-active data-popup-open:bg-editor-toolbar-hover";
const glyph = "flex size-5 items-center justify-center";
const rule = "mx-2 my-1 h-px flex-none bg-editor-toolbar-border";

/** A button's name and its keys, stacked, above it. */
function Hint({ label, keys, side = "top", children }: { label: string; keys?: string; side?: "top" | "left"; children: ReactElement }) {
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

const MARKS: { mark: string; name: string; hint: string; keys: string; icon: ReactNode }[] = [
  { mark: "strong", name: "Bold", hint: "Bold", keys: "⌘B", icon: <EditorIcons.bold className="size-[18px]" /> },
  { mark: "em", name: "Italic", hint: "Italicize", keys: "⌘I", icon: <EditorIcons.italic className="size-[18px]" /> },
  { mark: "underline", name: "Underline", hint: "Underline", keys: "⌘U", icon: <EditorIcons.underline className="size-[19px]" /> },
  { mark: "strike", name: "Strikethrough", hint: "Strike-through", keys: "⌘⇧S", icon: <EditorIcons.strikethrough className="size-[19px]" /> },
  { mark: "code", name: "Code", hint: "Mark as code", keys: "⌘E", icon: <EditorIcons.code className="size-[19px]" /> },
];

function MarkButton({ mark }: { mark: string }) {
  const m = MARKS.find((x) => x.mark === mark)!;
  const has = useEditorState((state) => !!state.schema.marks[mark]);
  if (!has) return null;
  return (
    <Hint label={m.hint} keys={m.keys}>
      <Toolbar.Mark mark={mark} aria-label={m.name} className={button}>
        <span className={glyph}>{m.icon}</span>
      </Toolbar.Mark>
    </Hint>
  );
}

/** Every mark off the selection: bold, links, colors. */
const clearFormat: Command = (state, dispatch) => {
  const { from, to, empty } = state.selection;
  if (empty) return false;
  if (dispatch) dispatch(state.tr.removeMark(from, to, null));
  return true;
};

const DEFAULT = "default";
const name = (color: string) => color[0]!.toUpperCase() + color.slice(1);
/** A swatch's 1px inner ring, tinted by its color (--editor-swatch-ring-<color>). */
const ringOf = (color?: string) => (color && color !== DEFAULT ? `var(--editor-swatch-ring-${color}, var(--editor-swatch-ring))` : "var(--editor-swatch-ring)");

/** A 30px cell with its 26px swatch: an `A` in the color, or a square of the background. */
function SwatchFace({ text, background }: { text?: string; background?: string }) {
  return (
    <span
      aria-hidden
      className="flex size-[26px] items-center justify-center rounded-[6px] font-medium text-[16px] shadow-[inset_0_0_0_1px_var(--ring)] group-data-checked/swatch:shadow-[inset_0_0_0_2px_var(--editor-swatch-checked-ring)]"
      style={
        {
          "--ring": ringOf(background ?? text),
          color: text && text !== DEFAULT ? `var(--editor-color-${text})` : undefined,
          background: background && background !== DEFAULT ? `var(--editor-highlight-${background})` : undefined,
        } as CSSProperties
      }
    >
      {text && "A"}
    </span>
  );
}

const cell = "group/swatch flex size-[30px] items-center justify-center rounded-[6px] outline-none data-highlighted:bg-editor-menu-highlight";

function Swatch({ value, label, text, background }: { value: string; label: string; text?: string; background?: string }) {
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

/** "Text color": the selection's color as an `A` in a box, opening "Recently used" (once a color is), then text colors and backgrounds. */
function ColorButton() {
  const view = useEditorView();
  const partProps = useBubblePart();
  const has = useEditorState((state) => !!state.schema.marks.text_color);
  const { text, background } = useSelectionColors();
  const recent = useRecentColors();
  const picked = useRef<EditorView | null>(null);
  if (!has) return null;
  const run = (command: Command) => {
    if (!view) return;
    picked.current = view;
    command(view.state, view.dispatch, view);
  };
  const pick = (color: PickedColor) => {
    rememberColor(color);
    run(color.kind === "text" ? setTextColor(color.color) : setHighlight(color.color));
  };
  const current = [text && name(text), background && `${name(background)} background`].filter(Boolean).join(", ");
  return (
    <EditorMenu
      onOpenChange={(open: boolean) => {
        if (open) picked.current = null;
      }}
    >
      <Hint label="Text color">
        <EditorMenuTrigger aria-label={current ? `Color: ${current}` : "Color"} className={button}>
          <span
            aria-hidden
            className="flex size-5 items-center justify-center rounded-[6px] font-medium text-[12px] shadow-[inset_0_0_0_1px_var(--ring)]"
            style={
              {
                "--ring": ringOf(background ?? text ?? undefined),
                color: text ? `var(--editor-color-${text})` : undefined,
                background: background ? `var(--editor-highlight-${background})` : undefined,
              } as CSSProperties
            }
          >
            A
          </span>
        </EditorMenuTrigger>
      </Hint>
      <EditorMenuContent
        {...partProps}
        aria-label="Color"
        sideOffset={4}
        className="w-[190px] min-w-0 p-0 [--editor-menu-radius:10px]"
        finalFocus={() => picked.current?.dom ?? true}
      >
        {!!recent.length && (
          <SwatchGroup label="Recently used">
            <div className={grid}>
              {recent.map((color) => (
                <Menu.Item key={`${color.kind}-${color.color}`} closeOnClick aria-label={colorName(color)} className={cell} onClick={() => pick(color)}>
                  {color.kind === "text" ? <SwatchFace text={color.color ?? DEFAULT} /> : <SwatchFace background={color.color ?? DEFAULT} />}
                </Menu.Item>
              ))}
            </div>
          </SwatchGroup>
        )}
        <SwatchGroup label="Text color">
          <EditorMenuRadioGroup className={grid} value={text ?? DEFAULT} onValueChange={(v: string) => pick({ kind: "text", color: v === DEFAULT ? null : v })}>
            <Swatch value={DEFAULT} label="Default" text={DEFAULT} />
            {COLORS.map((c) => (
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
            {COLORS.map((c) => (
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
    <Hint label="Add link" keys="⌘K">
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
    <Hint label="Mark as equation" keys="⌘⇧E">
      <Toolbar.Button aria-label="Equation" className={button} command={insertMathInline()}>
        <span className={glyph}>
          <EditorIcons.mathInline className="size-[19px]" />
        </span>
      </Toolbar.Button>
    </Hint>
  );
}

/** Notion's "Turn into", in its order, from the scene's own blocks. */
const TURN_INTO = [
  "Text",
  "Heading 1",
  "Heading 2",
  "Heading 3",
  "Bulleted list",
  "Numbered list",
  "To-do list",
  "Toggle list",
  "Code",
  "Quote",
  "Callout",
  "Toggle heading 1",
  "Toggle heading 2",
  "Toggle heading 3",
];

const choicesOf = (blocks: SlashItem[]): Choice[] =>
  TURN_INTO.flatMap((label) => {
    const item = blocks.find((b) => b.label === label);
    if (!item?.node) return [];
    const toggle = TOGGLE_HEADINGS.find((c) => c.label === label);
    if (toggle) return [toggle];
    const level = /^Heading (\d)$/.exec(label)?.[1];
    return [{ label, icon: item.icon, node: item.node, attrs: level ? { level: Number(level) } : undefined, command: item.command }];
  });

const cache = new WeakMap<SlashItem[], Choice[]>();

/**
 * The panel by the selection: "Turn into" on top, then a grid of text color, bold, italic,
 * underline, clear format, link, strikethrough, code and equation. It opens 16px right of and below
 * where the selection ends. Alt+F10 from the text moves into it, the arrows move along it, Escape
 * goes back.
 */
export function NotionToolbar({ blocks }: { blocks: SlashItem[] }) {
  let choices = cache.get(blocks);
  if (!choices) cache.set(blocks, (choices = choicesOf(blocks)));
  return (
    <BubbleToolbar placement="after" className="w-[192px] flex-col items-stretch gap-0">
      <BlockMenu
        label="Turn into"
        choices={choices}
        openOnHover
        side="right"
        sideOffset={0}
        escapeTo="text"
        tooltip={false}
        className="flex h-7 w-full items-center gap-2 rounded-[6px] pr-2 pl-1.5 text-[14px] text-editor-menu-foreground leading-[16.8px] outline-none transition-[background] duration-[20ms] ease-in hover:bg-editor-toolbar-hover focus-visible:shadow-[0_0_0_2px_#2383e2] data-popup-open:bg-editor-toolbar-hover"
        contentClassName="w-[220px] min-w-0 [--editor-menu-item-height:28px] [--editor-menu-item-padding-x:8px] [--editor-menu-item-radius:6px] [--editor-menu-item-gap:8px]"
        chevron={<SFChevronRight aria-hidden size={10} className="mr-[3px] flex-none text-(--notion-toolbar-muted)" />}
        trigger={(current) => (
          <>
            <span className={glyph}>
              <EditorIcons.text className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1 truncate text-left">{current?.node === "paragraph" || !current ? "Normal Text" : current.label}</span>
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
          <Toolbar.Button aria-label="Clear format" className={`${button} w-7`} command={clearFormat}>
            <span className={glyph}>
              <EditorIcons.clearFormatting className="size-[19px]" />
            </span>
          </Toolbar.Button>
        </Hint>
        <LinkButton />
        <MarkButton mark="strike" />
        <MarkButton mark="code" />
        <EquationButton />
      </Toolbar.Group>
    </BubbleToolbar>
  );
}
