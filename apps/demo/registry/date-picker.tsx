"use client";

import { Popover } from "@base-ui/react/popover";
import { firstDayOfWeek, formatLongDate, fromISODate, toISODate } from "@editor-components/mentions";
import { useDatePicker } from "@editor-components/mentions/react";
import { usePortalContainer } from "@editor-components/react";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

/**
 * The picker for a date mention: a click on one, Enter while one is selected, or `/date` opens a
 * month under it, and a day picked points the mention there. So does Alt+↓ beside one, for mentions
 * that aren't selectable. Shadcn's Base UI Calendar in a Base UI popover, styled by the
 * --editor-menu-* tokens; arrows move between days, Enter picks, Escape gives focus back to the text,
 * and focus leaving for elsewhere closes it. Its words and weeks are `defineMentions({ locale })`'s.
 * Needs `defineMentions()` and `defineMentionViews()`.
 */
export function DatePicker({ className }: { className?: string }) {
  const { open, date, locale, setDate, close, anchor, popupProps } = useDatePicker();
  const container = usePortalContainer();
  const selected = (date && fromISODate(date)) || undefined;
  const pick = (day: Date | undefined) => day && setDate(toISODate(day));
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the text.
        if (!next) close(reason === "escape-key");
      }}
    >
      <Popover.Portal container={container}>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
          className="z-50"
        >
          <Popover.Popup
            {...popupProps}
            aria-label="Date"
            initialFocus={false}
            finalFocus={false}
            className={cn(
              "flex origin-(--transform-origin) flex-col gap-2 p-3 outline-none",
              "rounded-editor-menu border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-editor-menu",
              "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
              className,
            )}
          >
            <div className="flex h-7 items-center justify-between gap-2 rounded-md border border-editor-menu-border px-2 text-sm">
              <span data-slot="date-picker-value" className="truncate">
                {date ? formatLongDate(date, { locale }) : null}
              </span>
              <button
                type="button"
                className="rounded px-1 font-medium text-editor-menu-muted text-xs hover:bg-editor-menu-hover hover:text-editor-menu-hover-foreground"
                onClick={() => setDate(toISODate(new Date()))}
              >
                Today
              </button>
            </div>
            {/* Keyed by the mention's day, so another mention's picker opens on its own month. */}
            <Calendar
              key={date}
              mode="single"
              required
              selected={selected}
              defaultMonth={selected}
              onSelect={pick}
              weekStartsOn={firstDayOfWeek(locale)}
              autoFocus
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
