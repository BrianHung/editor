// Written by scripts/check-diagnostics.mjs --write, from the codes the packages raise.

/**
 * Every diagnostic code, by the package that raises it: `DiagnosticCode` is one of its keys, so a
 * code autocompletes and a misspelt one doesn't compile. Another package adds its own by declaration
 * merging:
 *
 * ```ts
 * declare module "@editor-components/core" {
 *   interface DiagnosticCodes {
 *     "wiki/bad-block": "wiki";
 *   }
 * }
 * ```
 */
export interface DiagnosticCodes {
  "autocomplete/outside-root": "autocomplete";
  "autocomplete/source-failed": "autocomplete";
  "block-handle/missing-extension": "block-handle";
  "block-handle/outside-root": "block-handle";
  "block-selection/invalid-json": "block-selection";
  "block-selection/not-sibling-blocks": "block-selection";
  "code-block/outside-block": "code-block";
  "code-highlights/line-out-of-range": "code-highlights";
  "code-highlights/unknown-language": "code-highlights";
  "collaboration/missing-cursors": "collaboration";
  "collaboration/not-in-schema": "collaboration";
  "columns/no-block": "columns";
  "comments/no-item": "comments";
  "comments/range-outside-doc": "comments";
  "composer/missing-extension": "composer";
  "composer/no-attachment": "composer";
  "composer/no-attachments": "composer";
  "composer/outside-attachment": "composer";
  "composer/send-failed": "composer";
  "core/config-conflict": "core";
  "core/dispatch-in-listener": "core";
  "core/duplicate-name": "core";
  "core/facet-cycle": "core";
  "core/menu-item-threw": "core";
  "core/no-doc-node": "core";
  "core/no-dom": "core";
  "core/no-empty-doc": "core";
  "core/no-text-node": "core";
  "core/no-transaction-log": "core";
  "core/not-an-extension": "core";
  "core/not-in-schema": "core";
  "core/static-facet": "core";
  "core/undeclared-facet": "core";
  "embed/no-block": "embed";
  "extensions/invalid-block-width": "extensions";
  "extensions/not-in-schema": "extensions";
  "find/outside-root": "find";
  "link-popover/missing-extension": "link-popover";
  "link-popover/outside-root": "link-popover";
  "markdown/no-rules": "markdown";
  "math/no-equation": "math";
  "media/invalid-align": "media";
  "media/invalid-aspect-ratio": "media";
  "media/invalid-width": "media";
  "media/not-data-url": "media";
  "media/outside-root": "media";
  "mentions/missing-extension": "mentions";
  "message/no-content": "message";
  "message/no-markdown-rules": "message";
  "message/outside-root": "message";
  "page/invalid-attr": "page";
  "page/outside-root": "page";
  "react/extension-changed": "react";
  "react/extension-outside-root": "react";
  "react/outside-editor": "react";
  "react/outside-node-view": "react";
  "react/transaction-dropped": "react";
  "review/block-marks-not-kept": "review";
  "table-of-contents/component-with-filter": "table-of-contents";
  "table/invalid-colwidth": "table";
  "table/outside-root": "table";
}
