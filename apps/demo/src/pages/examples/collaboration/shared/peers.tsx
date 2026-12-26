import { Switch } from "@base-ui/react/switch";
import { Compartment, type Content, type Extension, plugin } from "@editor-components/core";
import { collaborationCursors } from "@editor-components/collaboration";
import { Editor, useEditorState, useExtension } from "@editor-components/react";
import { type Command, Plugin } from "prosemirror-state";
import { useMemo, useState } from "react";

/** One person at one editor: their name and their cursor's color. */
export interface Person {
  name: string;
  color: string;
}

export const people: [Person, Person] = [
  { name: "Ada", color: "#2383e2" },
  { name: "Grace", color: "#d44c47" },
];

/** An editor's binding, what puts it online, and what it starts with. */
export interface Pair {
  binding: Extension;
  connect: () => Extension;
  content?: Content | undefined;
}

/**
 * `command` as the editor's only undo (or redo): run, it applies whether or not there was anything to
 * take back, so the key stops there rather than reaching another history further down.
 */
export const only =
  (command: Command): Command =>
  (state, dispatch, view) =>
    command(state, dispatch, view) || dispatch !== undefined;

export const SEED = "<p>Two editors, one document: type in either. Turn one offline, edit both, and turn it back on.</p>";

/**
 * A replica's place in a room, for as long as the plugin is in the editor. It joins after the editor
 * is drawn, since joining changes the other editor.
 */
export const connection =
  <R,>(join: (replica: R) => () => void, replica: R) =>
  () =>
    plugin.of(
      new Plugin({
        view() {
          let leave: (() => void) | undefined;
          let gone = false;
          queueMicrotask(() => {
            if (!gone) leave = join(replica);
          });
          return {
            destroy() {
              gone = true;
              leave?.();
            },
          };
        },
      }),
    );

/** While mounted, the compartment holds `connection`: the editor is online. */
function Online({ compartment, connection }: { compartment: Compartment; connection: Extension }) {
  useExtension(connection, { compartment });
  return null;
}

/** Who else is in the document, as this editor knows from presence. */
function Here() {
  const others = useEditorState(collaborationCursors.collaboratorsOf) ?? [];
  return (
    <span className="flex items-center gap-1">
      <span className="sr-only">Also here: {others.map((c) => c.name).join(", ") || "no one"}</span>
      {others.map((c) => (
        <span key={c.id} aria-hidden title={c.name} className="size-2 rounded-full ring-1 ring-background" style={{ background: c.color }} />
      ))}
    </span>
  );
}

/**
 * One editor of the pair: `binding` is in it from the start, and `connect()` (what joins its replica
 * to the other) is in a compartment the switch fills and empties.
 */
function Peer({ person, binding, connect, content }: Pair & { person: Person }) {
  const [online, setOnline] = useState(true);
  const [network] = useState(() => Compartment.define("network"));
  const connection = useMemo(connect, [connect]);
  const extension = useMemo(() => [binding, network.of([])], [binding, network]);
  return (
    <Editor.Root extensions={extension} defaultContent={content}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between text-muted-foreground text-xs">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: person.color }} />
            {person.name}
            <Here />
          </span>
          {/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI's Switch renders the control inside it. */}
          <label className="flex items-center gap-2">
            Online
            <Switch.Root
              checked={online}
              onCheckedChange={setOnline}
              className="relative h-4 w-7 rounded-full bg-muted transition-colors data-checked:bg-primary"
            >
              <Switch.Thumb className="block size-3 translate-x-0.5 rounded-full bg-background transition-transform data-checked:translate-x-3.5" />
            </Switch.Root>
          </label>
        </div>
        <Editor.Content aria-label={`${person.name}'s editor`} className="min-h-32 rounded-md border px-3 py-2" />
        {online && <Online compartment={network} connection={connection} />}
      </div>
    </Editor.Root>
  );
}

/** Two editors side by side, each on its own replica of one document. */
export function Peers({ label, peers }: { label: string; peers: readonly [Pair, Pair] }) {
  return (
    <section aria-label={label} className="flex w-full flex-col gap-4 sm:flex-row">
      <Peer person={people[0]} {...peers[0]} />
      <Peer person={people[1]} {...peers[1]} />
    </section>
  );
}
