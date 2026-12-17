"use client";

import * as React from "react";

// The gallery is rendered ahead with its first tab, and picks the URL's tab as it hydrates. Until then,
// a link to another tab would show the first one, so a page opened with a hash keeps the gallery hidden
// for those frames.
const hide = `if (location.hash.length > 1) document.documentElement.dataset.galleryPending = ""`;

export function GalleryHash({ children }: { children: React.ReactNode }) {
  React.useLayoutEffect(() => {
    delete document.documentElement.dataset.galleryPending;
  }, []);
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: the site's own script, a constant */}
      <script dangerouslySetInnerHTML={{ __html: hide }} />
      <div className="[[data-gallery-pending]_&]:invisible">{children}</div>
    </>
  );
}
