import { NotionPage } from "@/registry/blocks/notion-page/notion-page";
import { SceneFrame } from "../kit";

/** The notion-page block in its window. */
export function NotionScene() {
  return (
    <SceneFrame label="Notion" styleId="notion" className="border-[rgb(55_53_47/0.16)] dark:border-white/10">
      <NotionPage />
    </SceneFrame>
  );
}
