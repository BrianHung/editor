import type { CompletionContext, CompletionResult, CompletionSource, Option } from "@editor-components/autocomplete";
import { insertMention } from "@editor-components/mentions";
import type { EditorView } from "prosemirror-view";
import { SFMegaphone } from "sf-symbols-lib/monochrome/SFMegaphone";
import { SFNumber } from "sf-symbols-lib/monochrome/SFNumber";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { AutocompleteMenu, type MenuCompletion } from "@/components/ui/autocomplete-menu";
import { EnterHint } from "@/components/ui/suggestion-popover";
import { people } from "../people";

/** Someone in the workspace, as Slack's `@` menu shows them: a picture or initial, whether they're around. */
export interface Member {
  id: string;
  name: string;
  detail?: string;
  presence: "active" | "away";
  you?: boolean;
}

/** The scene's workspace: you are Ada; Alan and Margaret are away. */
export const MEMBERS: Member[] = people.map((p) => ({
  id: p.id,
  name: p.name,
  detail: p.detail,
  presence: p.id === "alan" || p.id === "margaret" ? "away" : "active",
  you: p.id === "ada",
}));

const BROADCASTS = [
  { id: "channel", description: "Notify everyone in this channel." },
  { id: "everyone", description: "Notify everyone in your workspace." },
  { id: "here", description: "Notify every online member in this channel." },
];

export const CHANNELS = ["announcements", "design", "general", "random"];

/** A row of the `@` and `#` lists: a member, a notify-everyone mention (`@here`), or a channel. */
interface SlackOption extends MenuCompletion {
  kind?: "person" | "broadcast" | "channel";
  member?: Member;
  /** What a notify-everyone mention does. */
  description?: string;
}

/**
 * The workspace's members and channels, loaded from the server once, as Slack loads them when it
 * starts. Until they come, a list waits on them; after, it answers at once.
 */
let directory: Promise<void> | null = null;
let loaded = false;
export function loadDirectory(ms = 120): Promise<void> {
  directory ??= new Promise((resolve) =>
    setTimeout(() => {
      loaded = true;
      resolve();
    }, ms),
  );
  return directory;
}

/** `value` now if the directory is loaded, else once it is (and not at all once the query has moved on). */
function fromDirectory<T>(context: CompletionContext, value: () => T): T | Promise<T | null> {
  if (loaded) return value();
  return loadDirectory().then(() => (context.aborted ? null : value()));
}

const mention =
  (attrs: { id: string; kind: string; label: string }) =>
  (view: EditorView, _completion: unknown, from: number, to: number): void => {
    insertMention(attrs, { from, to })(view.state, view.dispatch);
  };

/**
 * `@`: the workspace's members, fetched once when the menu opens, then filtered as you type (a full
 * name may hold a space), and `@channel`, `@everyone`, `@here`.
 */
export const membersSource: CompletionSource<SlackOption> = (context) => {
  const at = context.trigger("@", { spaced: true });
  if (!at) return null;
  return fromDirectory(
    context,
    (): CompletionResult<SlackOption> => ({
      from: at.from,
      queryFrom: at.queryFrom,
      validFor: /^\S*( \S*)?$/,
      options: [
        ...MEMBERS.map(
          (member): SlackOption => ({
            kind: "person",
            member,
            label: member.name,
            detail: member.detail,
            // People before the notify-everyone mentions, among equal matches.
            boost: 1,
            apply: mention({ id: member.id, kind: "person", label: member.name }),
          }),
        ),
        ...BROADCASTS.map(
          (b): SlackOption => ({
            kind: "broadcast",
            description: b.description,
            label: b.id,
            apply: mention({ id: b.id, kind: "broadcast", label: b.id }),
          }),
        ),
      ],
    }),
  );
};

/** `#`: the workspace's channels; a pick is a channel mention, `#general`. */
export const channelsSource: CompletionSource<SlackOption> = (context) => {
  const at = context.trigger("#");
  if (!at) return null;
  return fromDirectory(
    context,
    (): CompletionResult<SlackOption> => ({
      from: at.from,
      queryFrom: at.queryFrom,
      validFor: /^[\w-]*$/,
      options: CHANNELS.map((name): SlackOption => ({ kind: "channel", label: name, apply: mention({ id: name, kind: "channel", label: name }) })),
    }),
  );
};

/** Away is a ring, active a dot, in Slack's green. */
function Presence({ presence }: { presence: Member["presence"] }) {
  return (
    <svg aria-label={presence === "active" ? "Active" : "Away"} role="img" viewBox="0 0 20 20" className="size-5 flex-none">
      {presence === "active" ? (
        <circle cx="10" cy="10" r="4.5" className="fill-(--editor-presence-active)" />
      ) : (
        <circle cx="10" cy="10" r="3.75" strokeWidth="1.5" className="fill-none stroke-(--editor-presence-away)" />
      )}
    </svg>
  );
}

function Row({ option }: { option: Option<SlackOption> }) {
  const c = option.completion;
  const { member } = c;
  if (member) {
    return (
      <>
        <span
          aria-hidden
          className="flex size-(--editor-menu-avatar-size) flex-none items-center justify-center rounded-editor-avatar bg-editor-avatar-background font-bold text-[11px] text-editor-avatar-foreground"
        >
          {member.name[0]}
        </span>
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate font-bold">
            {member.name}
            {member.you && " (you)"}
          </span>
          <Presence presence={member.presence} />
        </span>
        {member.detail && <span className="truncate text-editor-menu-muted">{member.detail}</span>}
        <EnterHint />
      </>
    );
  }
  if (c.kind === "broadcast")
    return (
      <>
        <span aria-hidden className="flex w-[15px] flex-none justify-center text-editor-menu-muted">
          <SFMegaphone size={15} />
        </span>
        <span className="min-w-0 truncate text-editor-menu-muted">
          <span className="mr-2 font-bold">@{c.label}</span>
          {c.description}
        </span>
        <EnterHint />
      </>
    );
  return (
    <>
      <span aria-hidden className="flex size-[18px] flex-none items-center justify-center">
        <SFNumber size={15} />
      </span>
      <span className="truncate font-bold">{c.label}</span>
      <EnterHint />
    </>
  );
}

/**
 * The `@` and `#` lists: one autocomplete menu over the box, a row per member (picture, name,
 * presence), notify-everyone mention or channel. It closes when nothing matches, as Slack's does.
 */
export function SlackMenus() {
  const channels = useAutocomplete<SlackOption>().options[0]?.completion.kind === "channel";
  return (
    <AutocompleteMenu<SlackOption>
      aria-label={channels ? "Channels" : "People"}
      className="w-max min-w-[min(var(--editor-menu-people-width),var(--available-width))] max-w-(--available-width) [--editor-menu-max-height:18rem]"
    >
      {(option) => <Row option={option} />}
    </AutocompleteMenu>
  );
}

/**
 * Both lists as one source: only one trigger is ever open, and the autocomplete asks only the
 * first of several pending sources in a transaction (each a source of its own would leave `#` unasked).
 */
export const slackSource: CompletionSource<SlackOption> = (context) => membersSource(context) ?? channelsSource(context);
