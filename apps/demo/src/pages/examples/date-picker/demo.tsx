import { union } from "@editor-components/core";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineMentions } from "@editor-components/mentions";
import { type DateValue, dateMention, defineDateMentions, toISODate } from "@editor-components/mentions/dates";
import { defineDateMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { DatePicker } from "@/components/ui/date-picker";
import { MentionMenu } from "@/components/ui/mention-menu";

const extension = union(
  defineBasicExtension(),
  defineMentions(),
  defineDateMentions(),
  defineDateMentionViews(),
  definePlaceholder({ text: "Type '@' and a day, or click a date" }),
);

/** A line of text ending in a date mention, as ProseMirror JSON. */
const line = (text: string, value: string | DateValue) => ({
  type: "paragraph",
  content: [
    { type: "text", text },
    { type: "mention", attrs: dateMention(value) },
    { type: "text", text: "." },
  ],
});

const today = toISODate(new Date());
const inThreeDays = toISODate(new Date(Date.now() + 3 * 86_400_000));
const content = {
  type: "doc",
  content: [
    line("Launch on ", today),
    line("Offsite ", { date: today, end: inThreeDays }),
    line("Review ", { date: `${today}T15:00Z`, end: `${today}T16:00Z`, timeZone: "UTC" }),
    { type: "paragraph" },
  ],
};

export function DatePickerDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Date picker demo" className="min-h-24 w-full max-w-xl" />
      <MentionMenu dates />
      <DatePicker />
    </Editor.Root>
  );
}
