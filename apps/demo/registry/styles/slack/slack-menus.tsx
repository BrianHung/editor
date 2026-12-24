// slack's copy of registry/blocks/slack-composer/slack-menus.tsx, written by `npm run build:styles` from it and registry/styles/slack.ts: edit those.
import type { CompletionContext, CompletionResult, CompletionSource, CompletionOption } from "@editor-components/autocomplete";
import { SFMegaphone } from "sf-symbols-lib/monochrome/SFMegaphone";
import { SFNumber } from "sf-symbols-lib/monochrome/SFNumber";
import { useAutocomplete } from "@editor-components/autocomplete/react";
import { AutocompleteMenu } from "@/registry/styles/slack/autocomplete-menu";
import { EnterHint, type MenuCompletion } from "@/registry/styles/slack/autocomplete-row";
import { applyMention } from "@/registry/styles/slack/mention-menu";
import { people } from "@/registry/styles/slack/sample-data";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/** Someone in the workspace, as Slack's `@` menu shows them: a picture or initial, whether they're around. */
interface Member {
  id: string;
  name: string;
  detail?: string | undefined;
  presence: "active" | "away";
  you?: boolean | undefined;
}

/** The scene's workspace: you are Ada; Alan and Margaret are away. */
const MEMBERS: Member[] = people.map((p) => ({
  id: p.id,
  name: p.label,
  detail: p.detail,
  presence: p.id === "alan" || p.id === "margaret" ? "away" : "active",
  you: p.id === "ada",
}));

const BROADCASTS = [
  { id: "channel", description: "Notify everyone in this channel." },
  { id: "everyone", description: "Notify everyone in your workspace." },
  { id: "here", description: "Notify every online member in this channel." },
];

const CHANNELS = ["announcements", "design", "general", "random"];

/** A row of the `@`, `#` and `/` lists: a member, a notify-everyone mention (`@here`), a channel, or a shortcut. */
interface SlackOption extends MenuCompletion {
  kind?: "person" | "broadcast" | "channel" | "shortcut" | undefined;
  member?: Member | undefined;
  /** What a notify-everyone mention or a shortcut does. */
  description?: string | undefined;
  /** What a shortcut takes: `[someone or #channel] [what] [when]`. */
  usage?: string | undefined;
}

/**
 * The workspace's members and channels, loaded from the server once, as Slack loads them when it
 * starts: `load()` begins it. Until they come, a list waits on them; after, it answers at once.
 */
export class Directory {
  private loading: Promise<void> | null = null;
  private loaded = false;

  private readonly ms: number;

  constructor(ms = 120) {
    this.ms = ms;
  }

  load(): Promise<void> {
    this.loading ??= new Promise((resolve) =>
      setTimeout(() => {
        this.loaded = true;
        resolve();
      }, this.ms),
    );
    return this.loading;
  }

  /** `value` now if it is loaded, else once it is (and not at all once the query has moved on). */
  read<T>(context: CompletionContext, value: () => T): T | Promise<T | null> {
    if (this.loaded) return value();
    return this.load().then(() => (context.aborted ? null : value()));
  }
}

/**
 * `@`: the workspace's members, fetched once when the menu opens, then filtered as you type (a full
 * name may hold a space), and `@channel`, `@everyone`, `@here`.
 */
const membersSource =
  (directory: Directory): CompletionSource<SlackOption> =>
  (context) => {
    const at = context.trigger("@", { spaced: true });
    if (!at) return null;
    return directory.read(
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
              apply: applyMention({ id: member.id, kind: "person", label: member.name }),
            }),
          ),
          ...BROADCASTS.map(
            (b): SlackOption => ({
              kind: "broadcast",
              description: b.description,
              label: b.id,
              apply: applyMention({ id: b.id, kind: "broadcast", label: b.id }),
            }),
          ),
        ],
      }),
    );
  };

/** `#`: the workspace's channels; a pick is a channel mention, `#general`. */
const channelsSource =
  (directory: Directory): CompletionSource<SlackOption> =>
  (context) => {
    const at = context.trigger("#");
    if (!at) return null;
    return directory.read(
      context,
      (): CompletionResult<SlackOption> => ({
        from: at.from,
        queryFrom: at.queryFrom,
        validFor: /^[\w-]*$/,
        options: CHANNELS.map((name): SlackOption => ({ kind: "channel", label: name, apply: applyMention({ id: name, kind: "channel", label: name }) })),
      }),
    );
  };

interface Shortcut {
  name: string;
  usage?: string | undefined;
  description: string;
}

const SHORTCUTS: Shortcut[] = [
  { name: "/collapse", description: "Collapse all files in the current channel or thread (opposite of /expand)" },
  { name: "/expand", description: "Expand all files in the current channel or thread (opposite of /collapse)" },
  { name: "/feed", usage: "help [or subscribe, list, remove...]", description: "Manage RSS subscriptions" },
  { name: "/me", usage: "your message", description: "Displays action text" },
  { name: "/open", usage: "channel", description: "Open a channel" },
  { name: "/remind", usage: "[someone or #channel] [what] [when]", description: "Set a reminder" },
  { name: "/shrug", usage: "your message", description: "Appends ¯\\_(ツ)_/¯ to your message" },
  { name: "/who", description: "List members of the current channel" },
];

/** Slack's mark: four rounded strokes in its four colors, for its built-in shortcuts. */
function SlackMark() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-5 flex-none">
      <rect x="6" y="2" width="3" height="16" rx="1.5" fill="#36c5f0" />
      <rect x="11" y="2" width="3" height="16" rx="1.5" fill="#2eb67d" />
      <rect x="2" y="6" width="16" height="3" rx="1.5" fill="#ecb22e" />
      <rect x="2" y="11" width="16" height="3" rx="1.5" fill="#e01e5a" />
    </svg>
  );
}

/** `/` at the start of a message: Slack's shortcuts; elsewhere a `/` is text. A pick writes the shortcut's name. */
const shortcutsSource: CompletionSource<SlackOption> = (context) => {
  const at = context.trigger("/");
  if (at?.from !== 1) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    validFor: /^\S*$/,
    options: SHORTCUTS.map((s): SlackOption => ({ kind: "shortcut", label: s.name.slice(1), usage: s.usage, description: s.description, apply: `${s.name} ` })),
  };
};

/** Away is a ring, active a dot, in Slack's green. */
function Presence({ presence }: { presence: Member["presence"] }) {
  return (
    <svg aria-label={presence === "active" ? "Active" : "Away"} role="img" viewBox="0 0 20 20" className="size-5 flex-none">
      {presence === "active" ? (
        <circle cx="10" cy="10" r="4.5" className="fill-[color:light-dark(#2bac76,_#3daa7c)]" />
      ) : (
        <circle cx="10" cy="10" r="3.75" strokeWidth="1.5" className="fill-none stroke-[color:light-dark(#5e5d60,_#9a9b9e)]" />
      )}
    </svg>
  );
}

function Row({ option }: { option: CompletionOption<SlackOption> }) {
  const c = option.completion;
  const { member } = c;
  if (member) {
    return (
      <>
        <span
          aria-hidden
          className="flex size-5 flex-none items-center justify-center font-bold text-[11px] rounded-[4px] bg-[color:#e8912d] text-[color:#fff] cn-slack-composer-row"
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
        {member.detail && <span className="cn-slack-composer-row-menu-muted truncate text-[light-dark(#454447,#b9babd)]">{member.detail}</span>}
        <EnterHint />
      </>
    );
  }
  if (c.kind === "shortcut")
    return (
      <>
        <span aria-hidden className="mt-1 ml-2">
          <SlackMark />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold leading-[22px]">
            /{c.label}
            {c.usage && ` ${c.usage}`}
          </span>
          <span className="truncate text-[13px] text-[color:light-dark(rgb(29_28_29_/_0.7),_rgb(232_232_232_/_0.7))] leading-[18px]">
            <span className="font-bold">Slack</span> · {c.description}
          </span>
        </span>
        <EnterHint />
      </>
    );
  if (c.kind === "broadcast")
    return (
      <>
        <span aria-hidden className="cn-slack-composer-row-2 flex w-[15px] flex-none justify-center text-[light-dark(#454447,#b9babd)]">
          <SFMegaphone size={15} />
        </span>
        <span className="cn-slack-composer-row-3 min-w-0 truncate text-[light-dark(#454447,#b9babd)]">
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

/** As wide as its rows, at least the people menu's width. */
const NARROW = "w-max min-w-[min(32rem,var(--available-width))] max-w-(--available-width) cn-slack-narrow";
const LISTS = {
  person: { label: "People", menu: "people", className: NARROW },
  channel: { label: "Channels", menu: "people", className: NARROW },
  shortcut: { label: "Shortcuts", menu: "shortcuts", className: "w-[min(35.75rem,var(--available-width))] rounded-[8px] cn-slack-shortcuts" },
};

/**
 * The `@`, `#` and `/` lists: one autocomplete menu over the box, a row per member (picture, name,
 * presence), notify-everyone mention, channel or shortcut. It closes when nothing matches, as Slack's does.
 */
export function SlackMenus({ className, ...props }: Omit<ComponentProps<typeof AutocompleteMenu.Popup>, "children" | "menu">) {
  const kind = useAutocomplete<SlackOption>().options[0]?.completion.kind;
  const list = LISTS[kind === "channel" || kind === "shortcut" ? kind : "person"];
  return (
    <AutocompleteMenu.Root trigger={["@", "#", "/"]}>
      <AutocompleteMenu.Content>
        <AutocompleteMenu.Popup menu={list.menu} className={cn(list.className, className)} {...props}>
          <AutocompleteMenu.List<SlackOption> aria-label={list.label}>
            {(option) => (
              <AutocompleteMenu.Item className={kind === "shortcut" ? "h-15 shrink-0 items-start py-2.5" : undefined}>
                <Row option={option} />
              </AutocompleteMenu.Item>
            )}
          </AutocompleteMenu.List>
        </AutocompleteMenu.Popup>
        <AutocompleteMenu.Preview />
      </AutocompleteMenu.Content>
    </AutocompleteMenu.Root>
  );
}

/**
 * The lists as one source: only one trigger is ever open, and the autocomplete asks only the
 * first of several pending sources in a transaction (each a source of its own would leave `#` unasked).
 */
/** `@`, `#` and `/`, the first two from `directory`. */
export const slackSource = (directory: Directory): CompletionSource<SlackOption> => {
  const members = membersSource(directory);
  const channels = channelsSource(directory);
  return (context) => members(context) ?? channels(context) ?? shortcutsSource(context);
};
