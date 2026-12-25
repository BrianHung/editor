// notion's copy of registry/slash-menu.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { type CompletionResult, type CompletionSource, completionSource, type CompletionOption, autocompletion } from "@editor-components/autocomplete";
import { Command, phrase, union } from "@editor-components/core";
import { blockActions } from "@editor-components/extensions/block-actions";
import { type BlockType, blockTypesOf } from "@editor-components/extensions/block-types";
import { type Palette, color } from "@editor-components/extensions/color";
import { useExtension, usePhrase } from "@editor-components/react";

import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type ComponentProps, type ReactNode, useMemo } from "react";
import { AutocompleteMenu } from "@/registry/styles/notion/autocomplete-menu";
import { type MenuCompletion, MenuLabel } from "@/registry/styles/notion/autocomplete-row";
import { blockIcon, inOrder } from "@/components/ui/block-types";
import { ColorSwatch, colorName } from "@/registry/styles/notion/color-menu";
import { palette as defaultPalette } from "@/components/ui/color-palette";
import { EditorIcons } from "@/lib/editor-icons";
import { keyLabels } from "@/registry/styles/notion/editor-tooltip";
import { cn } from "@/lib/utils";

/**
 * The `/` menu's order: text and headings, the lists (to-dos and toggle lists among
 * them), quote, code, callout, divider and equations, then toggle headings, a date, a table, an
 * image, a video, a file, an embed, columns and a table of contents. Block types the editor has
 * that it doesn't name come last.
 */
export const slashOrder = [
  "text",
  "heading-1",
  "heading-2",
  "heading-3",
  "heading-4",
  "bulleted-list",
  "numbered-list",
  "to-do-list",
  "toggle-list",
  "quote",
  "code",
  "callout",
  "divider",
  "math-block",
  "math-inline",
  "toggle-heading-1",
  "toggle-heading-2",
  "toggle-heading-3",
  "toggle-heading-4",
  "date",
  "table",
  "image",
  "video",
  "file",
  "embed",
  "columns-2",
  "columns-3",
  "columns-4",
  "columns-5",
  "table-of-contents",
];

/**
 * The heading each group is listed under. Groups show in the order their first block comes, and
 * groups under one heading are listed together: the lists are basic blocks, after the headings.
 * @phrases
 */
export const slashGroups: Readonly<Record<string, string>> = {
  text: "Basic blocks",
  list: "Basic blocks",
  block: "Blocks",
  math: "Math",
  advanced: "Advanced blocks",
  inline: "Inline",
  media: "Media",
  layout: "Layout",
};

/** The group of a block type the list shows apart from its own: toggle headings after the blocks and equations. */
const slashGroupOf = (type: BlockType) => (type.id.startsWith("toggle-heading-") ? "advanced" : type.group);

/**
 * What the list shows after `/` while nothing is typed.
 * @phrases
 */
const SEARCH_HINT = "Type to search";

/** A block type as a completion. */
export interface BlockCompletion extends MenuCompletion {
  /** Its block type's id. */
  id: string;
  /** What the description, under or after the label, says. */
  description?: string | undefined;
  /** The Markdown that makes the block, at the row's end. */
  markdown?: string | undefined;
}

const deleteRange =
  (from: number, to: number): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.delete(from, to));
    return true;
  };

/** Removes the `/query` and runs the block's command, as one change: one undo takes both back. A command that doesn't apply still clears the query. */
export const runBlock = (command: Command) => (view: EditorView, _: unknown, from: number, to: number) => {
  if (!Command.sequence(deleteRange(from, to), command)(view.state, view.dispatch, view)) deleteRange(from, to)(view.state, view.dispatch);
};

/** A block type as a row of the `/` list, under its group: it runs `insert`, or `turnInto`. `completion` overrides any of it (the icon's size, a section of its own). */
export function blockCompletion(type: BlockType, completion: Partial<BlockCompletion> = {}): BlockCompletion {
  const Icon = blockIcon(type);
  const command = type.insert ?? type.turnInto;
  return {
    id: type.id,
    label: type.title,
    keywords: type.keywords && [...type.keywords],
    section: slashGroups[slashGroupOf(type)] ?? type.group,
    icon: Icon && <Icon className="size-4 w-5 h-5 cn-slash-menu-icon" />,
    shortcut: type.shortcut && keyLabels(type.shortcut),
    description: type.description,
    markdown: type.markdown,
    apply: command ? runBlock(command) : () => {},
    ...completion,
  };
}

/**
 * With a query, every row is in one section, best match first.
 * @phrases
 */
const FILTERED = { name: "Filtered results" };
const filtered = (rows: readonly BlockCompletion[]) => rows.map((row) => ({ ...row, section: FILTERED }));

/** How well `query` finds `row`, as the menu scores rows: by its label, else (well below) its first keyword that matches; null for not at all. */
function scoreOf(row: BlockCompletion, query: string): number | null {
  const label = autocompletion.matchLabel(row.label, query);
  if (label) return label.score + (row.boost ?? 0) * 10;
  const word = (row.keywords ?? []).map((k) => autocompletion.matchKeyword(k, query)).find(Boolean);
  return word ? word.score - 500 + (row.boost ?? 0) * 10 : null;
}

/** The row `query` finds best, the first of equals, and its score. */
function best(rows: readonly BlockCompletion[], query: string) {
  let found: { row: BlockCompletion; score: number } | null = null;
  for (const row of rows) {
    const score = scoreOf(row, query);
    if (score !== null && (!found || score > found.score)) found = { row, score };
  }
  return found;
}

/**
 * On a line with text, the inserts and the Turn intos, the best Turn into ranked just after the best
 * insert, so `/head` lists "Heading 1 · Turn into" second: boosted to tie with it, and
 * given after it (ties keep the order given). The menu still ranks them, among the other sources' rows.
 */
function withTurnInto(found: readonly BlockCompletion[], turnInto: readonly BlockCompletion[], query: string): BlockCompletion[] {
  const insert = best(found, query);
  const turn = best(turnInto, query);
  if (!insert || !turn) return [...found, ...turnInto];
  const lifted = { ...turn.row, boost: (turn.row.boost ?? 0) + (insert.score - turn.score) / 10 };
  const at = found.indexOf(insert.row) + 1;
  // The other Turn intos after every insert: a boost below any match's score.
  const rest = turnInto.filter((row) => row !== turn.row).map((row) => ({ ...row, boost: (row.boost ?? 0) - 1000 }));
  return [...found.slice(0, at), lifted, ...found.slice(at), ...rest];
}

export interface SlashCompletionsOptions {
  /** Which block types it offers; every one the editor has by default. */
  filter?: ((type: BlockType) => boolean) | undefined;
  /** Their order, by id: `slashOrder` by default. */
  order?: readonly string[] | undefined;
  /** Each block type as a row; `blockCompletion` by default. */
  toCompletion?: ((type: BlockType) => BlockCompletion) | undefined;
  /** Rows before the blocks while nothing is typed after `/`, from the block types offered: a Suggested section. */
  suggested?: ((types: readonly BlockType[]) => BlockCompletion[]) | undefined;
  /** Keep the list up when nothing matches, for the menu's `empty`: always, or for this many characters past the last match. */
  keepEmpty?: boolean | number | undefined;
  /** End the list with an option that closes it, for the menu's `closeOption` row. */
  closeOption?: boolean | undefined;
  /** Shown after `/` while nothing is typed: "Type to search". */
  placeholder?: string | undefined;
}

/**
 * The `/` completions: the block types the editor's extensions add (`blockTypesOf`), so a message
 * box without tables never offers "Table". Picking one removes the `/query` and runs its command.
 */
export function slashCompletions({
  filter = () => true,
  order = slashOrder,
  toCompletion = (type) => blockCompletion(type),
  suggested,
  keepEmpty,
  closeOption,
  placeholder,
}: SlashCompletionsOptions = {}): CompletionSource<BlockCompletion> {
  // The rows for each editor's block types, made once.
  const rows = new WeakMap<
    readonly BlockType[],
    { blocks: BlockCompletion[]; found: BlockCompletion[]; turnInto: BlockCompletion[]; suggested: BlockCompletion[] }
  >();
  // The block types come in the editor's words (`blockTypesOf`), so a new translation is a new list.
  const rowsFor = (state: EditorState) => {
    const all = blockTypesOf(state);
    let made = rows.get(all);
    if (!made) {
      const types = inOrder(all, order).filter(filter);
      const blocks = types.map(toCompletion);
      // On a line with text, a search also offers to turn the line itself into a kind.
      const turnInto = blocks.flatMap((row, i) => {
        const command = !types[i]?.insert && types[i]?.turnInto;
        return command
          ? [
              {
                ...row,
                id: `turn-into-${row.id}`,
                keywords: [...(row.keywords ?? []), "turn into"],
                // After the label, muted, in every look: "Heading 1 · Turn into".
                action: phrase(state, "Turn into"),
                // The Markdown and keys make a block, so a Turn into row, which changes one, shows neither.
                markdown: undefined,
                shortcut: undefined,
                apply: runBlock(command),
              },
            ]
          : [];
      });
      made = { blocks, found: filtered(blocks), turnInto: filtered(turnInto), suggested: suggested?.(types) ?? [] };
      rows.set(all, made);
    }
    return made;
  };
  return (ctx) => {
    // Spaces too, for "2 col" or "toggle h"; a query that stops matching closes the list by `keepEmpty`.
    const at = ctx.trigger("/", { spaced: true });
    if (!at) return null;
    const { blocks, found, turnInto, suggested: first } = rowsFor(ctx.state);
    const line = ctx.state.doc.resolve(at.from).parent.textContent;
    const others = line.replace(`/${at.query}`, "").trim() !== "";
    return {
      from: at.from,
      queryFrom: at.queryFrom,
      options: at.query ? (others ? withTurnInto(found, turnInto, at.query) : found) : [...first, ...blocks],
      // The best Turn into is lifted for this query, so asked again on every key; otherwise when the
      // query starts or empties, for the suggested and Turn into rows to come and go.
      validFor: (query: string) => !(at.query && others) && !query === !at.query && /^(?:\S+ )*\S*$/.test(query),
      keepEmpty,
      closeOption,
      placeholder: placeholder && phrase(ctx.state, placeholder),
    } satisfies CompletionResult<BlockCompletion>;
  };
}

/** A block's row: its icon (on a tile where a style draws one), its label, a description where the style shows one, and its Markdown and keys. */
export function BlockRow({
  option,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  /** The block option the row shows: its icon, label, Markdown shortcut and keys. */
  option: CompletionOption<BlockCompletion>;
}) {
  const { icon, description, shortcut, markdown, action } = option.completion;
  return (
    <span data-slot="slash-menu-row" className={cn("contents", className)} {...props}>
      <span className="flex size-4 flex-none items-center justify-center border w-11.5 h-11.5 rounded-[4px] border-border/70 bg-background text-foreground/95 cn-slash-menu-block-row">
        {icon}
      </span>
      {/* The description goes under the label (block), after it (inline) or nowhere (none), as the style says. */}
      <span className="min-w-0 flex-1 truncate">
        <MenuLabel option={option} />
        {action && <span className="text-foreground/68 dark:text-foreground/59 cn-slash-menu-block-row-menu-muted"> · {action}</span>}
        {description && (
          <>
            {" "}
            <span data-slot="slash-menu-description" className="truncate text-xs text-foreground/68 dark:text-foreground/59 block cn-slash-menu-block-row-description-display">
              {description}
            </span>
          </>
        )}
      </span>
      {(markdown || shortcut) && (
        <span className="ml-auto flex flex-none items-center gap-2 absolute end-2 top-1/2 -translate-y-1/2 group-has-data-[slot=slash-menu-description]/item:top-2.75 group-has-data-[slot=slash-menu-description]/item:translate-y-0 cn-slash-menu-block-row-hints">
          {/* The Markdown shows unless a style hides it; the keys only where it shows shortcuts. */}
          {markdown && (
            <kbd
              aria-hidden
              dir="ltr"
              data-slot="slash-menu-markdown"
              className="font-sans text-xs leading-(--text-xs--line-height) block text-foreground/45.5"
            >
              {markdown}
            </kbd>
          )}
          {shortcut && (
            <kbd
              aria-hidden
              dir="ltr"
              data-slot="slash-menu-shortcut"
              className="font-normal font-sans text-xs leading-(--text-xs--line-height) tracking-[normal] text-foreground/45.5 flex"
            >
              {typeof shortcut === "string" ? shortcut : shortcut.join("")}
            </kbd>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Rows a `/` search adds to the blocks, ranked with them: each of `palette`'s
 * colors for the block's text or its background ("Red text", "Red background"), Duplicate and
 * Delete. None while nothing is typed after `/`.
 */
export function slashActions({ palette = defaultPalette }: { palette?: Palette | undefined } = {}): CompletionSource<BlockCompletion> {
  const kinds = [
    { kind: "color", id: "text", swatch: (color: string) => ({ color }), set: color.set },
    { kind: "background", id: "background", swatch: (background: string) => ({ background }), set: color.setBackground },
  ] as const;
  // In the editor's words, made again for a new translation, which gives new block types (`blockTypesOf`).
  const actionRows = (state: EditorState): BlockCompletion[] =>
    filtered([
      ...kinds.flatMap(({ kind, id, swatch, set }) =>
        Object.keys(palette).map((color) => ({
          id: `${id}-${color}`,
          label: colorName({ kind, color }, palette, (english, ...insert) => phrase(state, english, ...insert)),
          icon: <ColorSwatch {...swatch(color)} />,
          apply: runBlock((state, dispatch) => {
            const { $from } = state.selection;
            return set(color, $from.start() < $from.end() ? { from: $from.start(), to: $from.end() } : undefined)(state, dispatch);
          }),
        })),
      ),
      {
        id: "duplicate",
        label: phrase(state, "Duplicate"),
        icon: <EditorIcons.copy className="size-4 w-5 h-5 cn-slash-menu-actions-icon" />,
        shortcut: keyLabels("Mod-d"),
        apply: runBlock(blockActions.duplicate),
      },
      {
        id: "delete",
        label: phrase(state, "Delete"),
        icon: <EditorIcons.trash className="size-4 w-5 h-5 cn-slash-menu-actions-icon-glyph-size" />,
        apply: runBlock(blockActions.remove),
      },
    ]);
  const made = new WeakMap<readonly BlockType[], BlockCompletion[]>();
  const rowsFor = (state: EditorState) => {
    const types = blockTypesOf(state);
    const rows = made.get(types) ?? actionRows(state);
    made.set(types, rows);
    return rows;
  };
  return (ctx) => {
    const at = ctx.trigger("/", { spaced: true });
    return at?.query ? { from: at.from, queryFrom: at.queryFrom, options: rowsFor(ctx.state), validFor: /^(?:\S+ )*\S+$/ } : null;
  };
}

/**
 * Adds `slashCompletions()` to the editor while the component that calls it is mounted, for a `/`
 * menu of your own, and with `actions`, `slashActions`.
 * With nothing matching, the list stays open for two more characters, then closes and the text
 * stays.
 */
export function useSlashCompletions({
  filter,
  actions,
  palette,
}: {
  filter?: ((type: BlockType) => boolean) | undefined;
  actions?: boolean | undefined;
  palette?: Palette | undefined;
} = {}) {
  useExtension(
    useMemo(
      () =>
        union(
          completionSource.of(slashCompletions({ filter, keepEmpty: 2, closeOption: true, placeholder: SEARCH_HINT })),
          actions ? completionSource.of(slashActions({ palette })) : union(),
        ),
      [filter, actions, palette],
    ),
  );
}

/**
 * The `/` menu of the editor's block types, on `AutocompleteMenu`'s parts: `useSlashCompletions()`,
 * "Type to search" until a query, "No results" while nothing matches, and "Close menu · esc" under the list. Styled as the editor's menus.
 */
export function SlashMenu({
  filter,
  actions,
  palette,
  empty,
  className,
  ...props
}: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "menu"> & {
  /** Which block types it offers; every one the editor has by default. Keep it the same between renders. */
  filter?: ((type: BlockType) => boolean) | undefined;
  /** Colors and block actions too, found by a search (`slashActions`): for a page, not a message. */
  actions?: boolean | undefined;
  /** The colors `actions` offers. Default `palette` from color-palette. */
  palette?: Palette | undefined;
  /** What shows when nothing matches, for two characters past the last match; Enter then closes the menu and keeps the text. */
  empty?: ReactNode | undefined;
}) {
  useSlashCompletions({ filter, actions, palette });
  const say = usePhrase();
  return (
    <AutocompleteMenu.Root trigger="/" openWhenEmpty>
      <AutocompleteMenu.Content>
        <AutocompleteMenu.Popup data-slot="slash-menu" menu="blocks" className={className} {...props}>
          <AutocompleteMenu.List<BlockCompletion> aria-label={say("Blocks")}>
            {(option) => (
              <AutocompleteMenu.Item>
                <BlockRow option={option} />
              </AutocompleteMenu.Item>
            )}
          </AutocompleteMenu.List>
          <AutocompleteMenu.Empty>{empty ?? say("No results")}</AutocompleteMenu.Empty>
          <AutocompleteMenu.Footer>
            <AutocompleteMenu.CloseItem hint="esc">{say("Close menu")}</AutocompleteMenu.CloseItem>
          </AutocompleteMenu.Footer>
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Content>
    </AutocompleteMenu.Root>
  );
}
