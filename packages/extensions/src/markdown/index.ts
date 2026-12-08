import { union } from "@editor-components/core";
import { defineBlockquoteMarkdown } from "./blockquote";
import { defineBoldMarkdown } from "./bold";
import { defineCalloutMarkdown } from "./callout";
import { defineChecklistMarkdown } from "./checklist";
import { defineCodeMarkdown } from "./code";
import { defineColorMarkdown } from "./color";
import { defineFlatListMarkdown } from "./flat-list";
import { defineHardBreakMarkdown } from "./hard-break";
import { defineHeadingMarkdown } from "./heading";
import { defineHorizontalRuleMarkdown } from "./horizontal-rule";
import { defineItalicMarkdown } from "./italic";
import { defineLinkMarkdown } from "./link";
import { defineListMarkdown } from "./list";
import { defineParagraphMarkdown } from "./paragraph";
import { defineStrikeMarkdown } from "./strike";
import { defineSubscriptMarkdown } from "./subscript";
import { defineSuperscriptMarkdown } from "./superscript";
import { defineToggleHeadingMarkdown } from "./toggle-heading";
import { defineToggleListMarkdown } from "./toggle-list";
import { defineUnderlineMarkdown } from "./underline";

export {
  defineBlockquoteMarkdown,
  defineBoldMarkdown,
  defineCalloutMarkdown,
  defineChecklistMarkdown,
  defineCodeMarkdown,
  defineColorMarkdown,
  defineFlatListMarkdown,
  defineHardBreakMarkdown,
  defineHeadingMarkdown,
  defineHorizontalRuleMarkdown,
  defineItalicMarkdown,
  defineLinkMarkdown,
  defineListMarkdown,
  defineParagraphMarkdown,
  defineStrikeMarkdown,
  defineSubscriptMarkdown,
  defineSuperscriptMarkdown,
  defineToggleHeadingMarkdown,
  defineToggleListMarkdown,
  defineUnderlineMarkdown,
};

/**
 * Markdown for every node and mark in this package, for `toMarkdown` and `fromMarkdown` from
 * `@editor-components/markdown`. A rule for a node the editor doesn't have is left out, so this
 * goes beside any set of extensions. Each feature's rule is exported on its own too (`defineListMarkdown()`).
 */
export const defineExtensionsMarkdown = () =>
  union(
    defineParagraphMarkdown(),
    defineHeadingMarkdown(),
    defineBlockquoteMarkdown(),
    defineHorizontalRuleMarkdown(),
    defineHardBreakMarkdown(),
    defineListMarkdown(),
    defineChecklistMarkdown(),
    defineToggleListMarkdown(),
    defineFlatListMarkdown(),
    defineToggleHeadingMarkdown(),
    defineCalloutMarkdown(),
    defineBoldMarkdown(),
    defineItalicMarkdown(),
    defineStrikeMarkdown(),
    defineCodeMarkdown(),
    defineLinkMarkdown(),
    defineUnderlineMarkdown(),
    defineSubscriptMarkdown(),
    defineSuperscriptMarkdown(),
    defineColorMarkdown(),
  );
