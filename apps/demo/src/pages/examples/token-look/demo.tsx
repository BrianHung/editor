import "./look.css";
import { PortalContainerProvider } from "@editor-components/react";
import { useState } from "react";
import { definePage, PageEditor } from "@/components/page-editor";

const extension = definePage();

/** A page in a look made only of published tokens, set on a root of the app's own. */
export function TokenLookDemo() {
  // The menus portal out of the page, so they portal into the look's root too.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div className="token-look w-full max-w-xl">
      <PortalContainerProvider container={container}>
        <PageEditor
          extension={extension}
          className="pl-10"
          aria-label="Page in a token look"
          defaultContent="<h2>Field notes</h2><p>Only tokens draw this page: its type, colors, corners and menus.</p><pre><code>let look = tokens;</code></pre><p></p>"
        />
      </PortalContainerProvider>
      <div ref={setContainer} />
    </div>
  );
}
