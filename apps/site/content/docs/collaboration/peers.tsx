import { Switch } from "@base-ui/react/switch";
import { type Compartment, type Content, defineCompartment, type Extension, union } from "@editor-components/core";
import { Editor, useCompartment } from "@editor-components/react";
import { useMemo, useState } from "react";
import "./cursors.css";

/** One person at one editor: their name and their cursor's colour. */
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
  content?: Content;
}

/** While mounted, the compartment holds `connection`: the editor is online. */
function Online({ compartment, connection }: { compartment: Compartment; connection: Extension }) {
  useCompartment(compartment, connection);
  return null;
}

/**
 * One editor of the pair: `binding` is in it from the start, and `connect()` (what joins its replica
 * to the other) is in a compartment the switch fills and empties.
 */
function Peer({ person, binding, connect, content }: Pair & { person: Person }) {
  const [online, setOnline] = useState(true);
  const [network] = useState(() => defineCompartment());
  const connection = useMemo(connect, [connect]);
  const extension = useMemo(() => union(binding, network.of(union())), [binding, network]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between text-muted-foreground text-xs">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full" style={{ background: person.color }} />
          {person.name}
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
      <Editor.Root extension={extension} defaultContent={content}>
        <Editor.Content aria-label={`${person.name}'s editor`} className="min-h-32 rounded-md border px-3 py-2" />
        {online && <Online compartment={network} connection={connection} />}
      </Editor.Root>
    </div>
  );
}

/** Two editors side by side, each on its own replica of one document. */
export function Peers({ peers }: { peers: readonly [Pair, Pair] }) {
  return (
    <div className="flex w-full flex-col gap-4 sm:flex-row">
      <Peer person={people[0]} {...peers[0]} />
      <Peer person={people[1]} {...peers[1]} />
    </div>
  );
}
