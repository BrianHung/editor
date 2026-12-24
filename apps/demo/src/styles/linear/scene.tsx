import { LinearIssue } from "@/registry/styles/linear/linear-issue";
import { SceneFrame } from "../kit";

/** The linear-issue block in its window. */
export function LinearScene() {
  return (
    <SceneFrame label="Linear" styleId="linear" className="border-border">
      <LinearIssue />
    </SceneFrame>
  );
}
