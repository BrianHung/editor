import * as React from "react";
import { CodeBlock, CopyButton } from "@/components/site/code";
import { Collapsible, Tabs } from "@/components/site/docs";
import { LOOKS, type LookId, lookById, registrySource, type SceneView, sceneSource, tokensSource } from "@/looks";

/** The files behind a look: the registry item, the scene that places it, and the look's tokens. */
export function lookFiles(id: LookId) {
  const look = lookById(id);
  return [
    { name: `components/ui/${look.item}.tsx`, code: registrySource(look.item), lang: "tsx" as const },
    { name: `${id}.tsx`, code: sceneSource(id), lang: "tsx" as const },
    { name: "looks.css", code: tokensSource(id), lang: "css" as const },
  ];
}

export function Hero() {
  const [id, setId] = React.useState<LookId>("notion");
  const look = lookById(id);
  const files = React.useMemo(() => lookFiles(id), [id]);
  const [fileName, setFileName] = React.useState(files[0]!.name);
  const [view, setView] = React.useState<SceneView>("home");
  const file = files.find((f) => f.name === fileName) ?? files[0]!;

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        label="Look"
        value={id}
        onChange={(next) => {
          setId(next);
          setFileName(lookFiles(next)[0]!.name);
        }}
        items={LOOKS.map((l) => ({ value: l.id, label: l.label }))}
      />
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex min-h-[460px] flex-col items-center justify-center gap-4 px-4 py-8 sm:min-h-[580px] sm:px-10 sm:py-10">
          {look.chat ? (
            <Tabs
              label="Page"
              size="sm"
              bordered={false}
              value={view}
              onChange={setView}
              items={[
                { value: "home", label: "New chat" },
                { value: "chat", label: "Conversation" },
              ]}
            />
          ) : null}
          <look.Scene key={`${id}:${view}`} view={look.chat ? view : "home"} />
        </div>
        <div className="border-t border-border bg-code">
          <div className="flex h-10 items-center gap-2 pr-1.5 pl-4">
            <Tabs
              label="File"
              size="sm"
              bordered={false}
              value={file.name}
              onChange={setFileName}
              items={files.map((f) => ({ value: f.name, label: <span className="font-mono text-xs">{f.name.split("/").at(-1)}</span> }))}
              className="-mb-px h-full items-end"
            />
            <CopyButton text={file.code} className="ml-auto" />
          </div>
          <div className="border-t border-border">
            <Collapsible lines={file.code.split("\n").length} collapse={7} resetKey={`${id}:${file.name}`}>
              <CodeBlock code={file.code} lang={file.lang} />
            </Collapsible>
          </div>
        </div>
      </div>
    </div>
  );
}
