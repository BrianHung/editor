"use client";

import type { EmojiCompletion } from "@editor-components/emoji";
import { useEmojiCompletions } from "@editor-components/emoji/react";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { AutocompleteMenu, EnterHint, Match } from "@/components/ui/autocomplete-menu";
import { cn } from "@/lib/utils";

/**
 * The `:` menu of emoji, matched by shortcode and keyword, on `AutocompleteMenu`: it adds
 * the `:` completions to the editor while it is mounted. Needs `defineEmoji()`. It waits for two
 * characters after the colon, and stays closed while nothing matches.
 */
export function EmojiMenu({ className }: { className?: string | undefined }) {
  useEmojiCompletions();
  const { query } = useAutocomplete();
  return (
    <AutocompleteMenu<EmojiCompletion>
      aria-label="Emoji"
      trigger=":"
      menu="emoji"
      className={cn(
        "max-h-[min(var(--available-height),var(--editor-menu-emoji-max-height))] w-[min(var(--editor-menu-emoji-width),var(--available-width))]",
        className,
      )}
    >
      {({ completion }) => (
        <>
          <span aria-hidden className="w-(--editor-menu-emoji-size) flex-none text-center text-(length:--editor-menu-emoji-size) leading-none">
            {completion.emoji?.emoji}
          </span>
          <span className="truncate">
            :<Match text={completion.label} query={query} />:
          </span>
          <EnterHint />
        </>
      )}
    </AutocompleteMenu>
  );
}
