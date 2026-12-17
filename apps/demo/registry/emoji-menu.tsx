"use client";

import type { CompletionOption } from "@editor-components/autocomplete";
import type { EmojiCompletion } from "@editor-components/emoji";
import { type UseEmojiCompletionsOptions, useEmojiCompletions } from "@editor-components/emoji/react";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import { EnterHint, Match } from "@/components/ui/autocomplete-row";
import { cn } from "@/lib/utils";

/** Props for `EmojiMenu`: how the `:` list finds emoji (`useEmojiCompletions`' options), and how it lays them out. */
export interface EmojiMenuProps extends UseEmojiCompletionsOptions {
  /**
   * How many emoji a row holds: 1, a list of rows that name each one, by default; more, a grid of
   * emoji alone (`EmojiMenuCell`), which the arrow keys move through in both directions.
   */
  columns?: number | undefined;
  className?: string | undefined;
}

/**
 * The `:` menu of emoji, matched by shortcode and keyword, on `AutocompleteMenu`: it adds the `:`
 * completions to the editor while it is mounted. Needs `defineEmoji()`. It waits for two characters
 * after the colon, and stays closed while nothing matches. A list (`EmojiMenuRow`) by default, or a
 * grid (`EmojiMenuCell`) with `columns`. Its width and height are --editor-menu-emoji-width and
 * --editor-menu-emoji-max-height (`max-content` fits the rows); a grid's cells --editor-menu-emoji-cell-size.
 */
export function EmojiMenu({ columns = 1, className, ...options }: EmojiMenuProps) {
  useEmojiCompletions(options);
  return (
    <AutocompleteMenu.Root trigger=":">
      <AutocompleteMenu.Positioner>
        <AutocompleteMenu.Popup
          menu="emoji"
          className={cn(
            "max-h-[min(var(--available-height),var(--editor-menu-emoji-max-height))] max-w-(--available-width)",
            columns > 1 ? "w-max" : "w-(--editor-menu-emoji-width)",
            className,
          )}
        >
          <AutocompleteMenu.List<EmojiCompletion> aria-label="Emoji" columns={columns}>
            {(option) => (columns > 1 ? <EmojiMenuCell option={option} /> : <EmojiMenuRow option={option} />)}
          </AutocompleteMenu.List>
        </AutocompleteMenu.Popup>
      </AutocompleteMenu.Positioner>
    </AutocompleteMenu.Root>
  );
}

/** One emoji as a row: the emoji, its `:shortcode:` with the query marked, and the Enter hint while highlighted. */
export function EmojiMenuRow({ option }: { option: CompletionOption<EmojiCompletion> }) {
  const { query } = useAutocomplete();
  return (
    <AutocompleteMenu.Item>
      <span aria-hidden className="w-(--editor-menu-emoji-size) flex-none text-center text-(length:--editor-menu-emoji-size) leading-none">
        {option.completion.emoji?.emoji}
      </span>
      <span className="truncate">
        :<Match text={option.completion.label} query={query} />:
      </span>
      <EnterHint />
    </AutocompleteMenu.Item>
  );
}

/** One emoji as a grid's cell: the emoji alone, named by its shortcode for screen readers and on hover. */
export function EmojiMenuCell({ option }: { option: CompletionOption<EmojiCompletion> }) {
  const name = `:${option.completion.label}:`;
  return (
    <AutocompleteMenu.Item
      aria-label={name}
      title={name}
      className="size-(--editor-menu-emoji-cell-size) min-h-0 justify-center p-0 text-(length:--editor-menu-emoji-cell-glyph-size) leading-none"
    >
      {option.completion.emoji?.emoji}
    </AutocompleteMenu.Item>
  );
}
