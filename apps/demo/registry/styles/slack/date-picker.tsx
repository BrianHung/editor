// slack's copy of registry/date-picker.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
"use client";

import { dayAndTime, firstDayOfWeek, formatLongDate, fromISODate, toISODate } from "@editor-components/mentions/dates/format";
import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import { type DateChange, type DateFormat, type DatePicker as OpenDate, type DateValue, dateMentions } from "@editor-components/mentions/dates";
import { type Phrase, type UsePopup, useEditorState, useEditorView, usePhrase, usePopup } from "@editor-components/react";
import { usePortalContainer } from "@editor-components/react/utils";
import { type ReactNode, useId, useMemo } from "react";
import type { DateRange } from "react-day-picker";
import { EditorCalendar } from "@/registry/styles/slack/editor-calendar";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorPopoverContent, type EditorPopoverContentProps, useFinalFocus } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { menuItem } from "@/registry/styles/slack/editor-menu";
import { cn } from "@/lib/utils";

/** The formats' names, as the picker lists them. */
const FORMAT_LABELS: Record<DateFormat, string> = {
  relative: "Relative",
  full: "Full date",
  "month-day-year": "Month/Day/Year",
  "day-month-year": "Day/Month/Year",
  "year-month-day": "Year/Month/Day",
};

const LOCAL = "local";

/** Every time zone the runtime knows, by name, and the reader's own first. */
const timeZones = (say: Phrase): Record<string, string> =>
  Object.fromEntries([[LOCAL, say("Local time")], ...Intl.supportedValuesOf("timeZone").map((zone) => [zone, zone.replaceAll("_", " ")])]);

const field = "flex h-7 items-center gap-2 rounded-md border px-2 text-sm border-transparent cn-date-picker-field";
const control =
  "rounded px-1 outline-none focus-visible:ring-2 focus-visible:ring-primary/50 hover:bg-muted-foreground/9.5 hover:text-[color:inherit] [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring dark:[&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:bg-ring/71 [&:where(.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*)]:hover:text-white cn-date-picker-control";

/** A day of the value, written out, and its time in a field of its own (named `timeLabel`) while it has one. */
function DateField({
  label,
  timeLabel,
  day,
  time,
  locale,
  onTime,
  children,
}: {
  label: string;
  timeLabel: string;
  day: string;
  time: string | null;
  locale: Intl.LocalesArgument;
  onTime: (time: string) => void;
  children?: ReactNode | undefined;
}) {
  return (
    <div className={field}>
      <span className="min-w-0 flex-1 truncate">
        <span className="sr-only">{label}: </span>
        <span data-slot="date-picker-value">{formatLongDate(day, { locale })}</span>
      </span>
      {time !== null && (
        <input
          type="time"
          aria-label={timeLabel}
          value={time}
          required
          onChange={(event) => event.target.value && onTime(event.target.value)}
          className={cn(control, "bg-transparent tabular-nums")}
        />
      )}
      {children}
    </div>
  );
}

/** A row that turns a part of the date on and off: Base UI's Switch, named by its row's words. */
function ToggleRow({ label, checked, onCheckedChange }: { label: string; checked: boolean; onCheckedChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex h-7 items-center justify-between gap-4 px-1 text-sm">
      <span id={id}>{label}</span>
      <Switch.Root
        aria-labelledby={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="cn-date-picker-root flex h-4.5 w-7.5 flex-none rounded-full bg-border p-0.5 outline-none transition-[background] duration-200 focus-visible:ring-2 focus-visible:ring-primary/50 data-checked:bg-primary"
      >
        <Switch.Thumb className="cn-date-picker-thumb aspect-square h-full rounded-full bg-background transition-transform duration-200 ease-out data-checked:translate-x-3 motion-reduce:transition-none" />
      </Switch.Root>
    </div>
  );
}

/** A labelled choice of one of `items`: Base UI's Select, its list in its own portal (a part of the picker). */
function SelectRow({
  label,
  value,
  items,
  onValueChange,
  partProps,
}: {
  label: string;
  value: string;
  items: Record<string, string>;
  onValueChange: (value: string) => void;
  partProps: UsePopup<OpenDate>["partProps"];
}) {
  const container = usePortalContainer();
  const id = useId();
  return (
    <div className="flex h-7 items-center justify-between gap-4 px-1 text-sm">
      <span id={id}>{label}</span>
      <Select.Root items={items} value={value} onValueChange={(next) => next !== null && onValueChange(next)} modal={false}>
        <Select.Trigger aria-labelledby={id} className={cn(control, "flex min-w-0 items-center gap-1 text-foreground/83.5 cn-date-picker-trigger")}>
          <Select.Value className="max-w-40 truncate" />
          <Select.Icon>
            <EditorIcons.dropdown aria-hidden />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={container}>
          <Select.Positioner {...partProps} side="bottom" align="end" sideOffset={4} collisionPadding={8} alignItemWithTrigger={false} className="z-50">
            <Select.Popup className="max-h-(--available-height) min-w-36 overflow-y-auto bg-popover p-1 text-popover-foreground text-sm outline-none rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] in-data-[slot=editor-menu-content]:rounded-[4px] cn-date-picker-popup">
              {Object.entries(items).map(([item, text]) => (
                <Select.Item key={item} value={item} className={cn(menuItem, "h-7 justify-between gap-3 py-0 data-highlighted:text-[color:inherit] [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring dark:[&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:bg-ring/71 [&:where(_.style-slack_:where([data-slot=editor-menu-content]),_.style-slack_:where([data-slot=editor-menu-content])_*_)]:data-highlighted:text-white cn-date-picker-item")}>
                  <Select.ItemText>{text}</Select.ItemText>
                  <Select.ItemIndicator>
                    <EditorIcons.check aria-hidden className="size-3.5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

/**
 * The picker for a date mention: a click on one, Enter while one is selected, or `/date`
 * opens it under the mention (Alt+↓ beside one too, for mentions that aren't selectable). At its top
 * the date written out, with a field for its time while it has one; under it shadcn's Base UI
 * EditorCalendar, which picks a range while the date has an end; then switches for an end date and for
 * times, and selects for the format and, with times, the time zone. Arrows move between days, Enter
 * picks, Tab goes through the rest, and Escape gives focus back to the text. A day picked for a date
 * with neither an end nor a time closes it; otherwise it stays open while you change the rest.
 * Reminders are left out: they need a host to send them. Its words and weeks are
 * `dateMentions({ locale })`'s, its look the editor's menus'. Needs `mentions()`, and
 * `dateMentions()` from `@editor-components/mentions/react`.
 */
export function DatePicker({ className, ...props }: Omit<EditorPopoverContentProps, "children">) {
  const finalFocus = useFinalFocus();
  const popup = usePopup(dateMentions.picker);
  const { open, target: value, close, anchor, popupProps } = popup;
  const view = useEditorView();
  const picker: Picker = {
    ...popup,
    locale: useEditorState(dateMentions.localeOf),
    change: (change) => void (view && value && dateMentions.setDate(change, value.pos)(view.state, view.dispatch)),
    setDate: (date) => {
      if (view && value) dateMentions.setDate(date, value.pos)(view.state, view.dispatch);
      close();
    },
  };
  const zone = value?.timeZone ?? undefined;
  const start = value && dayAndTime(value.date, zone);
  const end = value?.end ? dayAndTime(value.end, zone) : null;
  const say = usePhrase();
  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the text.
        if (!next) close({ focus: reason === "escape-key" });
      }}
    >
      <EditorPopoverContent
        data-slot="date-picker"
        anchor={anchor}
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={8}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        {...popupProps}
        aria-label={say("Date")}
        initialFocus={false}
        finalFocus={finalFocus}
        className={cn(
          "flex max-h-(--available-height) w-auto origin-(--transform-origin) flex-col gap-2 overflow-y-auto p-3 font-[inherit] text-[length:inherit] outline-none",
          "data-open:animate-none data-closed:animate-none bg-popover text-popover-foreground ring-0 rounded-[6px] border-0 border-transparent shadow-[0_0_0_1px_--alpha(var(--foreground)/13%),_0_4px_12px_0_--alpha(var(--color-black)/8%)] in-data-[slot=editor-menu-content]:rounded-[4px] cn-date-picker-editor-popover-content",
          "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {value && start && (
          <>
            <DateFields picker={picker} start={start} end={end} />
            <DateCalendar picker={picker} start={start} end={end} />
            <DateFormatOptions picker={picker} timed={start.time !== null} ranged={!!end} />
          </>
        )}
      </EditorPopoverContent>
    </Popover>
  );
}

type DayAndTime = { day: string; time: string | null };

/** The open picker, with what its fields do: `setDate` sets the date and closes, `change` keeps it open. */
interface Picker extends UsePopup<OpenDate> {
  locale: Intl.LocalesArgument;
  setDate: (date: string | DateValue) => void;
  change: (change: DateChange) => void;
}

/** The date's start (with Today, for a plain date) and its end, each with its time. */
function DateFields({ picker, start, end }: { picker: Picker; start: DayAndTime; end: DayAndTime | null }) {
  const { locale, setDate, change } = picker;
  const ranged = !!end;
  const say = usePhrase();
  return (
    <div className="flex flex-col gap-1.5">
      <DateField
        label={say(ranged ? "Start" : "Date")}
        timeLabel={say(ranged ? "Start time" : "Time")}
        day={start.day}
        time={start.time}
        locale={locale}
        onTime={(time) => change({ time })}
      >
        {!ranged && start.time === null && (
          <button
            type="button"
            className={cn(control, "font-medium text-xs text-foreground/83.5 cn-date-picker-fields")}
            onClick={() => setDate(toISODate(new Date()))}
          >
            {say("Today")}
          </button>
        )}
      </DateField>
      {end && (
        <DateField
          label={say("End")}
          timeLabel={say("End time")}
          day={end.day}
          time={end.time}
          locale={locale}
          onTime={(time) => change({ time, of: "end" })}
        />
      )}
    </div>
  );
}

/** The month, picking a day, or a range while the date has an end. */
function DateCalendar({ picker, start, end }: { picker: Picker; start: DayAndTime; end: DayAndTime | null }) {
  const { locale, setDate, change } = picker;
  // Which mention it is open on: its calendar is drawn afresh, on its month, for each.
  const pos = useEditorState((state) => dateMentions.pickerOf(state)?.pos ?? null);
  const from = fromISODate(start.day) || undefined;
  const to = (end && fromISODate(end.day)) || undefined;
  const pickDay = (day: Date | undefined) => {
    if (!day) return;
    if (start.time !== null) change({ days: { from: toISODate(day) } });
    else setDate(toISODate(day));
  };
  const pickRange = (range: DateRange | undefined) => {
    if (range?.from) change({ days: { from: toISODate(range.from), to: toISODate(range.to ?? range.from) } });
  };
  // Keyed by the mention, so another mention's picker opens on its own month, and one calendar
  // stays as an end or times come and go, focus where it was.
  return end ? (
    <EditorCalendar
      key={pos}
      mode="range"
      required
      selected={from && { from, to }}
      {...(from && { defaultMonth: from })}
      onSelect={pickRange}
      weekStartsOn={firstDayOfWeek(locale)}
      autoFocus
    />
  ) : (
    <EditorCalendar
      key={pos}
      mode="single"
      required
      selected={from}
      {...(from && { defaultMonth: from })}
      onSelect={pickDay}
      weekStartsOn={firstDayOfWeek(locale)}
      autoFocus
    />
  );
}

/** End date and Include time, the format, and with a time its zone. */
function DateFormatOptions({ picker, timed, ranged }: { picker: Picker; timed: boolean; ranged: boolean }) {
  const { target: value, change, partProps } = picker;
  const say = usePhrase();
  const formats = useMemo(() => Object.fromEntries(dateMentions.formats.map((format) => [format, say(FORMAT_LABELS[format])])), [say]);
  const zones = useMemo(() => (timed ? timeZones(say) : {}), [timed, say]);
  return (
    <div className="-mx-1 flex flex-col border-t pt-1.5 border-transparent cn-date-picker-options">
      <ToggleRow label={say("End date")} checked={ranged} onCheckedChange={(includeEnd) => change({ includeEnd })} />
      <ToggleRow label={say("Include time")} checked={timed} onCheckedChange={(includeTime) => change({ includeTime })} />
      <SelectRow
        label={say("Date format")}
        value={value?.format ?? "relative"}
        items={formats}
        partProps={partProps}
        onValueChange={(format) => dateMentions.isFormat(format) && change({ format })}
      />
      {timed && (
        <SelectRow
          label={say("Time zone")}
          value={value?.timeZone ?? LOCAL}
          items={zones}
          partProps={partProps}
          onValueChange={(timeZone) => change({ timeZone: timeZone === LOCAL ? null : timeZone })}
        />
      )}
    </div>
  );
}
