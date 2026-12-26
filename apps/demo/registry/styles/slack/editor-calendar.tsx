// slack's copy of registry/editor-calendar.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
"use client";

import type { ComponentProps } from "react";
import { useEffect, useRef } from "react";
import { type CustomComponents, type DayButton, DayPicker, getDefaultClassNames } from "react-day-picker";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** A day's button, and the month's arrows: square, as wide as a cell, highlighted under the pointer. */
const cellButton =
  "inline-flex size-(--cell-size) items-center justify-center rounded-(--cell-radius) outline-none select-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-50 aria-disabled:opacity-50 hover:bg-muted-foreground/9.5 hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring/71 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-white cn-editor-calendar-cell";

/**
 * A month of days to pick from: shadcn's Base UI Calendar (react-day-picker, as shadcn composes it),
 * in shadcn's popover colors. A cell is 2rem square with 6px corners; the picked day is in the accent, its number in the
 * menu's background, and today's number in the accent. Takes every `DayPicker` prop: `mode="single"`,
 * `selected`, `onSelect`, `locale`.
 */
function EditorCalendar({ className, classNames, showOutsideDays = true, locale, components, ...props }: ComponentProps<typeof DayPicker>) {
  const defaults = getDefaultClassNames();
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={locale}
      className={cn(
        "group/calendar [--cell-radius:--spacing(1.5)] [--cell-size:2rem]",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className,
      )}
      classNames={{
        root: cn("w-fit", defaults.root),
        months: cn("relative flex flex-col gap-4", defaults.months),
        month: cn("flex w-full flex-col gap-1", defaults.month),
        nav: cn("absolute inset-x-0 top-0 flex w-full items-center justify-end gap-0.5", defaults.nav),
        button_previous: cn(cellButton, "size-6 text-foreground/83.5 cn-editor-calendar-button-previous", defaults.button_previous),
        button_next: cn(cellButton, "size-6 text-foreground/83.5 cn-editor-calendar-button-next", defaults.button_next),
        month_caption: cn("flex h-6 w-full items-center px-1.5", defaults.month_caption),
        caption_label: cn("select-none font-medium text-sm", defaults.caption_label),
        month_grid: cn("w-full border-collapse", defaults.month_grid),
        weekdays: cn("flex", defaults.weekdays),
        weekday: cn("w-(--cell-size) select-none font-normal text-xs leading-(--cell-size) text-foreground/83.5 cn-editor-calendar-weekday", defaults.weekday),
        week: cn("flex w-full", defaults.week),
        day: cn("group/day relative size-(--cell-size) p-0 text-center select-none", defaults.day),
        today: cn("cn-editor-calendar-today text-primary", defaults.today),
        range_start: cn("rounded-l-(--cell-radius) bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71 cn-editor-calendar-range-start", defaults.range_start),
        range_middle: cn("bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71 cn-editor-calendar-range-middle", defaults.range_middle),
        range_end: cn("rounded-r-(--cell-radius) bg-muted-foreground/9.5 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:bg-ring/71 cn-editor-calendar-range-end", defaults.range_end),
        outside: cn("text-foreground/83.5 cn-editor-calendar-outside", defaults.outside),
        disabled: cn("opacity-50 text-foreground/83.5 cn-editor-calendar-disabled", defaults.disabled),
        hidden: cn("invisible", defaults.hidden),
        ...classNames,
      }}
      components={{ Root: CalendarRoot, Chevron: CalendarChevron, DayButton: EditorCalendarDayButton, ...components }}
      {...props}
    />
  );
}

function CalendarRoot({ className, rootRef, ...props }: ComponentProps<CustomComponents["Root"]>) {
  return <div data-slot="editor-calendar" ref={rootRef} className={className} {...props} />;
}

function CalendarChevron({ className, orientation }: ComponentProps<CustomComponents["Chevron"]>) {
  const Icon = orientation === "left" ? EditorIcons.chevronLeft : orientation === "right" ? EditorIcons.chevronRight : EditorIcons.chevronDown;
  return <Icon className={cn("size-3.5", className)} />;
}

/** A day of the `EditorCalendar`: the picked one, or a range's ends, in the accent, the days between on a band; focus follows the keyboard's day. */
function EditorCalendarDayButton({ className, day, modifiers, ...props }: ComponentProps<typeof DayButton>) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);
  return (
    <button
      ref={ref}
      type="button"
      data-slot="editor-calendar-day-button"
      data-day={day.date.toLocaleDateString()}
      data-selected-single={(modifiers.selected && !modifiers.range_start && !modifiers.range_end && !modifiers.range_middle) || undefined}
      data-range-start={modifiers.range_start || undefined}
      data-range-end={modifiers.range_end || undefined}
      data-range-middle={modifiers.range_middle || undefined}
      className={cn(
        cellButton,
        "text-sm leading-none",
        "data-selected-single:bg-primary data-selected-single:text-popover data-selected-single:hover:bg-primary data-selected-single:hover:text-popover",
        "data-range-start:bg-primary data-range-start:text-popover data-range-end:bg-primary data-range-end:text-popover",
        "data-range-middle:rounded-none",
        className,
      )}
      {...props}
    />
  );
}

export { EditorCalendar, EditorCalendarDayButton };
