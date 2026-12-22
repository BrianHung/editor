"use client";

import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import { type DateFormat, datePickerOf, dateMentions } from "@editor-components/mentions/dates";
import { type UseDatePicker, useDatePicker } from "@editor-components/mentions/react";
import { type Say, useEditorState, usePhrase, usePortalContainer } from "@editor-components/react";
import { type ReactNode, useId, useMemo } from "react";
import type { DateRange } from "react-day-picker";
import { EditorCalendar } from "@/components/ui/editor-calendar";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorPopoverContent, type EditorPopoverContentProps } from "@/components/ui/editor-popover";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Notion's names for the formats. */
const FORMAT_LABELS: Record<DateFormat, string> = {
  relative: "Relative",
  full: "Full date",
  "month-day-year": "Month/Day/Year",
  "day-month-year": "Day/Month/Year",
  "year-month-day": "Year/Month/Day",
};

const LOCAL = "local";

/** Every time zone the runtime knows, by name, and the reader's own first. */
const timeZones = (say: Say): Record<string, string> =>
  Object.fromEntries([[LOCAL, say("Local time")], ...Intl.supportedValuesOf("timeZone").map((zone) => [zone, zone.replaceAll("_", " ")])]);

const field = "flex h-7 items-center gap-2 rounded-md border border-editor-menu-border px-2 text-sm";
const control =
  "rounded px-1 outline-none hover:bg-editor-menu-hover hover:text-editor-menu-hover-foreground focus-visible:ring-2 focus-visible:ring-editor-accent/50";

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
        <span data-slot="date-picker-value">{dateMentions.formatLong(day, { locale })}</span>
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
        className="flex h-(--editor-switch-height) w-(--editor-switch-width) flex-none rounded-full bg-[var(--editor-switch-background,var(--editor-border))] p-(--editor-switch-padding) outline-none transition-[background] duration-200 focus-visible:ring-2 focus-visible:ring-editor-accent/50 data-checked:bg-[var(--editor-switch-checked-background,var(--editor-accent))]"
      >
        <Switch.Thumb className="aspect-square h-full rounded-full bg-(--editor-switch-thumb) transition-transform duration-200 ease-out data-checked:translate-x-[calc(var(--editor-switch-width)-var(--editor-switch-height))] motion-reduce:transition-none" />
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
  partProps: UseDatePicker["partProps"];
}) {
  const container = usePortalContainer();
  const id = useId();
  return (
    <div className="flex h-7 items-center justify-between gap-4 px-1 text-sm">
      <span id={id}>{label}</span>
      <Select.Root items={items} value={value} onValueChange={(next) => next !== null && onValueChange(next)} modal={false}>
        <Select.Trigger aria-labelledby={id} className={cn(control, "flex min-w-0 items-center gap-1 text-editor-menu-muted")}>
          <Select.Value className="max-w-40 truncate" />
          <Select.Icon>
            <EditorIcons.chevronDown aria-hidden className="size-(--editor-icon-size-sm)" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={container}>
          <Select.Positioner {...partProps} side="bottom" align="end" sideOffset={4} collisionPadding={8} alignItemWithTrigger={false} className="z-50">
            <Select.Popup className="max-h-(--available-height) min-w-36 overflow-y-auto rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-1 text-editor-menu-foreground text-sm shadow-editor-menu outline-none">
              {Object.entries(items).map(([item, text]) => (
                <Select.Item
                  key={item}
                  value={item}
                  className="flex h-7 cursor-default items-center justify-between gap-3 rounded-md px-2 outline-none data-highlighted:bg-editor-menu-hover data-highlighted:text-editor-menu-hover-foreground"
                >
                  <Select.ItemText>{text}</Select.ItemText>
                  <Select.ItemIndicator>
                    <EditorIcons.check aria-hidden className="size-(--editor-icon-size-sm)" />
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
 * The picker for a date mention, as Notion's: a click on one, Enter while one is selected, or `/date`
 * opens it under the mention (Alt+↓ beside one too, for mentions that aren't selectable). At its top
 * the date written out, with a field for its time while it has one; under it shadcn's Base UI
 * EditorCalendar, which picks a range while the date has an end; then switches for an end date and for
 * times, and selects for the format and, with times, the time zone. Arrows move between days, Enter
 * picks, Tab goes through the rest, and Escape gives focus back to the text. A day picked for a date
 * with neither an end nor a time closes it; otherwise it stays open while you change the rest.
 * Reminders are left out: they need a host to send them. Its words and weeks are
 * `dateMentions({ locale })`'s, its look the --editor-menu-* tokens. Needs `mentions()`, and
 * `dateMentions()` from `@editor-components/mentions/react`.
 */
export function DatePicker({ className, ...props }: Omit<EditorPopoverContentProps, "children">) {
  const picker = useDatePicker();
  const { open, value, close, anchor, popupProps } = picker;
  const zone = value?.timeZone ?? undefined;
  const start = value && dateMentions.dayAndTime(value.date, zone);
  const end = value?.end ? dateMentions.dayAndTime(value.end, zone) : null;
  const say = usePhrase();
  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => {
        // A click elsewhere leaves focus where it went; Escape gives it back to the text.
        if (!next) close({ focus: reason === "escape-key" });
      }}
    >
      {/* `popupProps` carries `data-slot="date-picker"`. */}
      <EditorPopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={8}
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        {...popupProps}
        aria-label={say("Date")}
        initialFocus={false}
        finalFocus={false}
        className={cn(
          "flex max-h-(--available-height) w-auto origin-(--transform-origin) flex-col gap-2 overflow-y-auto p-3 font-[inherit] text-[length:inherit] outline-none",
          "animate-none! rounded-(--editor-menu-radius) border border-editor-menu-border bg-editor-menu-background text-editor-menu-foreground shadow-(--editor-menu-shadow) ring-0",
          "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {value && start && (
          <>
            <DateFields picker={picker} start={start} end={end} />
            <DateCalendar picker={picker} start={start} end={end} />
            <DateOptions picker={picker} timed={start.time !== null} ranged={!!end} />
          </>
        )}
      </EditorPopoverContent>
    </Popover>
  );
}

type DayAndTime = { day: string; time: string | null };

/** The date's start (with Today, for a plain date) and its end, each with its time. */
function DateFields({ picker, start, end }: { picker: UseDatePicker; start: DayAndTime; end: DayAndTime | null }) {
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
          <button type="button" className={cn(control, "font-medium text-editor-menu-muted text-xs")} onClick={() => setDate(dateMentions.toISO(new Date()))}>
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
function DateCalendar({ picker, start, end }: { picker: UseDatePicker; start: DayAndTime; end: DayAndTime | null }) {
  const { locale, setDate, change } = picker;
  // Which mention it is open on: its calendar is drawn afresh, on its month, for each.
  const pos = useEditorState((state) => datePickerOf(state)?.pos ?? null);
  const from = dateMentions.fromISO(start.day) || undefined;
  const to = (end && dateMentions.fromISO(end.day)) || undefined;
  const pickDay = (day: Date | undefined) => {
    if (!day) return;
    if (start.time !== null) change({ days: { from: dateMentions.toISO(day) } });
    else setDate(dateMentions.toISO(day));
  };
  const pickRange = (range: DateRange | undefined) => {
    if (range?.from) change({ days: { from: dateMentions.toISO(range.from), to: dateMentions.toISO(range.to ?? range.from) } });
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
      weekStartsOn={dateMentions.firstDayOfWeek(locale)}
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
      weekStartsOn={dateMentions.firstDayOfWeek(locale)}
      autoFocus
    />
  );
}

/** End date and Include time, the format, and with a time its zone. */
function DateOptions({ picker, timed, ranged }: { picker: UseDatePicker; timed: boolean; ranged: boolean }) {
  const { value, change, partProps } = picker;
  const say = usePhrase();
  const formats = useMemo(() => Object.fromEntries(dateMentions.formats.map((format) => [format, say(FORMAT_LABELS[format])])), [say]);
  const zones = useMemo(() => (timed ? timeZones(say) : {}), [timed, say]);
  return (
    <div className="-mx-1 flex flex-col border-editor-menu-border border-t pt-1.5">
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
