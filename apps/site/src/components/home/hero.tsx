"use client";

import * as React from "react";
import { ClientOnly, CodeBlock, Collapsible, CopyButton, Tabs } from "@brianhung/docs-ui";
import { registrySource, type SceneView, STYLES, type StyleId, styleById, styleSource } from "@/styles";

/** The files behind a appStyle: the registry item, the scene that places it, and the appStyle's tokens. */
export function styleFiles(id: StyleId) {
  const appStyle = styleById(id);
  return [
    { name: `components/ui/${appStyle.item}.tsx`, code: registrySource(appStyle.item), lang: "tsx" as const },
    { name: `styles/${id}/scene.tsx`, code: styleSource(id, "scene.tsx"), lang: "tsx" as const },
    ...(appStyle.Composer ? [{ name: `styles/${id}/composer.tsx`, code: styleSource(id, "composer.tsx"), lang: "tsx" as const }] : []),
    { name: `styles/${id}/style.css`, code: styleSource(id, "style.css"), lang: "css" as const },
  ];
}

export function Hero() {
  const [id, setId] = React.useState<StyleId>("notion");
  const appStyle = styleById(id);
  const files = React.useMemo(() => styleFiles(id), [id]);
  const [fileName, setFileName] = React.useState(files[0]!.name);
  const [view, setView] = React.useState<SceneView>("home");
  const file = files.find((f) => f.name === fileName) ?? files[0]!;

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        label="Style"
        value={id}
        onChange={(next) => {
          setId(next);
          setFileName(styleFiles(next)[0]!.name);
        }}
        items={STYLES.map((l) => ({ value: l.id, label: l.label }))}
      />
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex min-h-[460px] flex-col items-center justify-center gap-4 px-4 py-8 sm:min-h-[580px] sm:px-10 sm:py-10">
          {appStyle.chat ? (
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
          <ClientOnly>
            <appStyle.Scene key={`${id}:${view}`} view={appStyle.chat ? view : "home"} />
          </ClientOnly>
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
