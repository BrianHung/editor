"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

/**
 * A scene, kept to itself when it throws: it says so and offers to draw it again, and every
 * other scene on the page goes on. An editor whose DOM was changed from outside it (an `execCommand`,
 * which sends no `beforeinput`) can throw as React redraws it.
 */
export class SceneBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center gap-2 text-[13px] text-muted-foreground">
        This sample stopped working.
        <Button variant="outline" size="sm" onClick={() => this.setState({ failed: false })}>
          Draw it again
        </Button>
      </div>
    );
  }
}
