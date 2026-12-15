import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import * as React from "react";
import { type Mentionable, MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { defineMessage, MessageComposer } from "@/components/message-composer";

const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
  { id: "alan", kind: "person", label: "Alan Turing", detail: "Research" },
];

const ANCHORS = [
  { value: "caret", label: "Caret" },
  { value: "box", label: "Box" },
  { value: "element", label: "Element" },
] as const;
type Anchor = (typeof ANCHORS)[number]["value"];

/**
 * Where the `/` and `@` menus open: at the caret, above the whole box at its edge (as Slack's and
 * Claude's do), or against an element of the app's, here the strip above the box.
 */
export function MenuAnchorDemo() {
  const [anchor, setAnchor] = React.useState<Anchor>("caret");
  const [strip, setStrip] = React.useState<HTMLDivElement | null>(null);
  const [message] = React.useState(() => union(defineComposer(), defineMessage()));
  return (
    <div className="flex w-full max-w-xl flex-col gap-3 pt-40">
      <div ref={setStrip} data-testid="anchor-element" className="flex items-center justify-between gap-2 self-end rounded-lg border border-dashed px-2 py-1">
        <span className="text-muted-foreground text-xs">Menus open against</span>
        <ToggleGroup
          aria-label="Menus open against"
          value={[anchor]}
          onValueChange={(value) => value[0] && setAnchor(value[0] as Anchor)}
          className="flex gap-0.5"
        >
          {ANCHORS.map((a) => (
            <Toggle key={a.value} value={a.value} className="rounded-md px-2 py-0.5 text-xs data-pressed:bg-muted">
              {a.label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      <Editor.Root extension={message}>
        <MessageComposer placeholder="Type / or @" menuAnchor={anchor === "element" ? (strip ?? "caret") : anchor}>
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start />
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
          <SlashMenu />
          <MentionMenu sections={[{ items: people }]} />
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}
