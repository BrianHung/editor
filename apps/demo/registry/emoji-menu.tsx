"use client";

import type { EmojiMatch } from "@editor-components/emoji";
import { useEmojiMenu } from "@editor-components/emoji/react";
import { SuggestionMenu } from "@editor-components/react";
import { SuggestionPopover } from "@/components/ui/suggestion-popover";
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
      className={cn("max-h-[min(var(--available-height),18rem)] w-[min(var(--editor-menu-width),18rem)]", className)}
    >
      {(results: EmojiMatch[]) =>
        results.map((match) => (
          <SuggestionMenu.Item
            key={match.unified}
            item={match}
            className="flex cursor-default select-none items-center gap-2 rounded-editor-menu-item px-2 py-1 text-(length:--editor-menu-font-size) data-highlighted:bg-editor-menu-highlight data-highlighted:text-editor-menu-highlight-foreground"
          >
            <span aria-hidden className="w-5 flex-none text-center text-[1.15em] leading-none">
              {match.emoji}
            </span>
            <span className="truncate">:{match.shortcode}:</span>
          </SuggestionMenu.Item>
        ))
      }
    </SuggestionPopover>
  );
}
