import { union } from "@editor-components/core";
import { defineBlockquoteMarkdown } from "../blockquote/markdown";
import { defineBoldMarkdown } from "../bold/markdown";
import { defineCalloutMarkdown } from "../callout/markdown";
import { defineChecklistMarkdown } from "../checklist/markdown";
import { defineCodeMarkdown } from "../code/markdown";
import { defineColorMarkdown } from "../color/markdown";
import { defineHardBreakMarkdown } from "../hard-break/markdown";
import { defineHeadingMarkdown } from "../heading/markdown";
import { defineHorizontalRuleMarkdown } from "../horizontal-rule/markdown";
import { defineItalicMarkdown } from "../italic/markdown";
import { defineLinkMarkdown } from "../link/markdown";
import { defineListMarkdown } from "../list/markdown";
import { defineParagraphMarkdown } from "../paragraph/markdown";
import { defineStrikeMarkdown } from "../strike/markdown";
import { defineSubscriptMarkdown } from "../subscript/markdown";
import { defineSuperscriptMarkdown } from "../superscript/markdown";
import { defineToggleHeadingMarkdown } from "../toggle-heading/markdown";
import { defineToggleListMarkdown } from "../toggle-list/markdown";
import { defineUnderlineMarkdown } from "../underline/markdown";

export {
  defineBlockquoteMarkdown,
  defineBoldMarkdown,
  defineCalloutMarkdown,
  defineChecklistMarkdown,
  defineCodeMarkdown,
  defineColorMarkdown,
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
