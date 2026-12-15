import * as React from "react";
import { ClientOnly, CodeBlock, Collapsible, CopyButton, Tabs } from "@/components/showcase";
// Relative: the docs site has its own showcase, and shares this.
import { SceneBoundary } from "../../components/scene-boundary";
import { registrySource, STYLES, type StyleId, styleById, styleSource } from "@/styles";
import { SceneFlush } from "@/styles/kit";

interface StyleFile {
  name: string;
  code: string;
  lang: "tsx" | "css";
}

/** The files behind a style: the registry item, the scene that places it, and the style's tokens. */
export function styleFiles(id: StyleId): [StyleFile, ...StyleFile[]] {
  const appStyle = styleById(id);
  return [
    { name: `components/ui/${appStyle.item}.tsx`, code: registrySource(appStyle.item), lang: "tsx" as const },
    { name: `styles/${id}/scene.tsx`, code: styleSource(id, "scene.tsx"), lang: "tsx" as const },
    ...(appStyle.Composer ? [{ name: `styles/${id}/composer.tsx`, code: styleSource(id, "composer.tsx"), lang: "tsx" as const }] : []),
    { name: `@editor-components/react/styles/${id}.css`, code: styleSource(id, "style.css"), lang: "css" as const },
  ];
}

export function Hero() {
  const [id, setId] = React.useState<StyleId>("notion");
  const appStyle = styleById(id);
  const files = React.useMemo(() => styleFiles(id), [id]);
  const [fileName, setFileName] = React.useState(files[0].name);
  const file = files.find((f) => f.name === fileName) ?? files[0];

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        label="Style"
        value={id}
        onChange={(next) => {
          setId(next);
          setFileName(styleFiles(next)[0].name);
        }}
        items={STYLES.map((l) => ({ value: l.id, label: l.label }))}
      />
      <div className="overflow-hidden rounded-xl border border-border">
        {/* The scene fills the frame: its window's border and corners are the frame's. A chat app shows a conversation in progress. */}
        <SceneFlush.Provider value>
          <ClientOnly>
            <SceneBoundary key={id}>
              <appStyle.Scene view={appStyle.chat ? "chat" : "home"} />
            </SceneBoundary>
          </ClientOnly>
        </SceneFlush.Provider>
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
