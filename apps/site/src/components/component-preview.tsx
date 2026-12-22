"use client";

import { ComponentPreview as Preview } from "@brianhung/docs-ui";
import type { ComponentProps } from "react";
import { SceneBoundary } from "../../../demo/src/components/scene-boundary";

/** The chrome's preview, with its live demo kept to itself: a demo that throws says so in its box, and the page goes on. */
export function ComponentPreview({ children, ...props }: ComponentProps<typeof Preview>) {
  return (
    <Preview {...props}>
      <SceneBoundary>{children}</SceneBoundary>
    </Preview>
  );
}
