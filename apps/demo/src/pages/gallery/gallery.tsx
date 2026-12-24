import * as React from "react";
import { Tabs } from "@/components/showcase";
import { STYLES, type Style, type StyleId, styleById } from "@/styles";
import { StyleGallery as ChatGPTGallery } from "@/styles/chatgpt/surfaces";
import { StyleGallery as ClaudeGallery } from "@/styles/claude/surfaces";
import { StyleGallery as LinearGallery } from "@/styles/linear/surfaces";
import { StyleGallery as NotionGallery } from "@/styles/notion/surfaces";
import { StyleGallery as SlackGallery } from "@/styles/slack/surfaces";

/** Each style's gallery, from its copy of surfaces.tsx: the parts in the style's classes. */
const GALLERIES: Record<StyleId, React.ComponentType<{ appStyle: Style }>> = {
  notion: NotionGallery,
  linear: LinearGallery,
  slack: SlackGallery,
  claude: ClaudeGallery,
  chatgpt: ChatGPTGallery,
};

const tabFromHash = (): StyleId => {
  const id = location.hash.slice(1);
  return (STYLES.find((l) => l.id === id) ?? STYLES[0]).id;
};
const onHashChange = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};

export function GalleryPage() {
  // The URL's tab, read before the first paint; a page rendered ahead (the docs site's) has no hash,
  // so it shows the first and hydrates to the URL's.
  const styleId = React.useSyncExternalStore(onHashChange, tabFromHash, () => STYLES[0].id);
  const appStyle = styleById(styleId);
  // The underline moves only when a tab is picked, not as the page takes the URL's.
  const [picked, setPicked] = React.useState(false);
  const select = (id: StyleId) => {
    setPicked(true);
    location.replace(`#${id}`);
  };
  const Gallery = GALLERIES[styleId];

  return (
    <div className="flex flex-col gap-8">
      <Tabs
        label="Style"
        value={styleId}
        onChange={select}
        items={STYLES.map((l) => ({ value: l.id, label: l.label }))}
        className={picked ? undefined : "*:after:transition-none"}
      />
      <Gallery key={appStyle.id} appStyle={appStyle} />
    </div>
  );
}
