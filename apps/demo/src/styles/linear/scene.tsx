import { LinearIssue } from "@/registry/blocks/linear-issue/linear-issue";
import { SceneFrame } from "../kit";

/** The linear-issue block in its window. */
export function LinearScene() {
  return (
    <SceneFrame label="Linear" styleId="linear" className="border-(--editor-border)">
      <LinearIssue />
    </SceneFrame>
  );
}
