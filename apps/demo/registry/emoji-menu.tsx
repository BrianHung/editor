"use client";

import type { EmojiMatch } from "@editor-components/emoji";
import { useEmojiMenu } from "@editor-components/emoji/react";
import { SuggestionMenu } from "@editor-components/react";
import { EnterHint, Match, SuggestionPopover, suggestionItem } from "@/components/ui/suggestion-popover";
import { cn } from "@/lib/utils";

/**
 * The `:` menu of emoji, matched by shortcode and keyword. Needs `defineTrigger({ chars: { ":": "emoji" } })`
 * and `defineEmoji()`. It waits for two characters after the colon, and stays closed while nothing matches.
 */
export function EmojiMenu({ className }: { className?: string }) {
  const menu = useEmojiMenu();
  return (
    <SuggestionPopover
      // Nothing to offer yet (`:s`, `:zzz`): no popover, though the trigger is open.
      menu={menu.items.length ? menu : { ...menu, open: null }}
      aria-label="Emoji"
      className={cn(
        "max-h-[min(var(--available-height),var(--editor-menu-emoji-max-height))] w-[min(var(--editor-menu-emoji-width),var(--available-width))]",
        className,
      )}
    >
      {(results: EmojiMatch[]) =>
        results.map((match) => (
          <SuggestionMenu.Item key={match.unified} item={match} className={suggestionItem}>
            <span aria-hidden className="w-(--editor-menu-emoji-size) flex-none text-center text-(length:--editor-menu-emoji-size) leading-none">
              {match.emoji}
            </span>
            <span className="truncate">
              :<Match text={match.shortcode} query={menu.query} />:
            </span>
            <EnterHint />
          </SuggestionMenu.Item>
        ))
      }
    </SuggestionPopover>
  );
}
