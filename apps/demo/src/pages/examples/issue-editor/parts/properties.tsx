import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";
import { EditorCalendar } from "@/components/ui/editor-calendar";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuTrigger,
  menuSurface,
} from "@/components/ui/editor-menu";

export const STATUSES = ["Backlog", "Todo", "In progress", "Done"] as const;
export const PRIORITIES = ["No priority", "Low", "Medium", "High", "Urgent"] as const;
export const ASSIGNEES = ["Unassigned", "Ada Lovelace", "Grace Hopper", "Katherine Johnson"] as const;
export const LABELS = ["Bug", "Feature", "Docs", "Performance"] as const;

/** The issue's properties, which the app owns: the editor never stores them. */
export interface Issue {
  status: (typeof STATUSES)[number];
  priority: (typeof PRIORITIES)[number];
  assignee: (typeof ASSIGNEES)[number];
  labels: string[];
  due: Date | undefined;
}

const trigger =
  "flex h-8 w-full items-center rounded-md px-2 text-left text-(--editor-foreground) text-sm hover:bg-editor-menu-hover focus-visible:outline-2 focus-visible:outline-(--editor-accent)";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
      <span className="text-(--editor-muted) text-xs">{label}</span>
      {children}
    </div>
  );
}

/** One value of a few, as a menu of radio items. */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (value: T) => void }) {
  return (
    <Row label={label}>
      <EditorMenu>
        <EditorMenuTrigger aria-label={`${label}: ${value}`} className={trigger}>
          {value}
        </EditorMenuTrigger>
        <EditorMenuContent>
          <EditorMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
            {options.map((option) => (
              <EditorMenuRadioItem key={option} value={option} closeOnClick>
                {option}
              </EditorMenuRadioItem>
            ))}
          </EditorMenuRadioGroup>
        </EditorMenuContent>
      </EditorMenu>
    </Row>
  );
}

/** The column beside the description: status, assignee, priority, labels and due date. */
export function IssueProperties({ issue, onChange }: { issue: Issue; onChange: (issue: Issue) => void }) {
  const set =
    <K extends keyof Issue>(key: K) =>
    (value: Issue[K]) =>
      onChange({ ...issue, [key]: value });
  const toggleLabel = (label: string, on: boolean) => set("labels")(on ? [...issue.labels, label] : issue.labels.filter((l) => l !== label));
  return (
    <aside aria-label="Properties" className="flex flex-col gap-1">
      <Choice label="Status" value={issue.status} options={STATUSES} onChange={set("status")} />
      <Choice label="Assignee" value={issue.assignee} options={ASSIGNEES} onChange={set("assignee")} />
      <Choice label="Priority" value={issue.priority} options={PRIORITIES} onChange={set("priority")} />
      <Row label="Labels">
        <EditorMenu>
          <EditorMenuTrigger aria-label="Labels" className={trigger}>
            {issue.labels.length ? issue.labels.join(", ") : "Add labels"}
          </EditorMenuTrigger>
          <EditorMenuContent>
            {LABELS.map((label) => (
              <EditorMenuCheckboxItem key={label} checked={issue.labels.includes(label)} onCheckedChange={(on) => toggleLabel(label, on)}>
                {label}
              </EditorMenuCheckboxItem>
            ))}
          </EditorMenuContent>
        </EditorMenu>
      </Row>
      <Row label="Due date">
        <Popover.Root>
          <Popover.Trigger aria-label="Due date" className={trigger}>
            {issue.due ? issue.due.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Set due date"}
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="start" sideOffset={4} className="z-50">
              <Popover.Popup className={menuSurface}>
                <EditorCalendar mode="single" selected={issue.due} onSelect={set("due")} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </Row>
    </aside>
  );
}
