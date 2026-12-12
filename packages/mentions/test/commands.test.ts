import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { defineMentions, insertMention, mentionBeforeToText } from "../src";
import { deleteMentionBefore, selectMentionBefore } from "../src/commands";

const extension = union(defineBasicExtension(), defineMentions());
const builders = tagged(extension);
const { doc, p, pre } = builders;
const mention: Builder =
  builders.mention ??
  (() => {
    throw new Error("No mention in the schema");
  })();
const ada = { id: "ada", label: "Ada Lovelace" };

describe("insertMention", () => {
  test("puts a mention and a space in place of the selection", () =>
    apply(extension, doc(p("hi <a>@ad<b>")), insertMention(ada), doc(p("hi ", mention(ada), " <a>"))));

  test("in place of a range, keeping a space that is already there", () =>
    apply(extension, doc(p("hi @ad<a> there")), insertMention(ada, { from: 4, to: 7 }), doc(p("hi ", mention(ada), " <a>there"))));

  test("fails in code", () => apply(extension, doc(pre("x<a>")), insertMention(ada), null));
});

describe("Backspace after a mention", () => {
  test("selectMentionBefore selects it", () =>
    expect(apply(extension, doc(p("hi ", mention(ada), "<a>")), selectMentionBefore, doc(p("hi ", mention(ada)))).selection.toJSON()).toEqual({
      type: "node",
      anchor: 4,
    }));

  test("deleteMentionBefore deletes it whole", () => apply(extension, doc(p("hi ", mention(ada), "<a>!")), deleteMentionBefore, doc(p("hi <a>!"))));

  test("mentionBeforeToText turns it back into its text, less the last character", () =>
    apply(extension, doc(p("hi ", mention(ada), "<a>")), mentionBeforeToText, doc(p("hi @Ada Lovelac<a>"))));

  test("each fails with no mention just before the cursor", () => {
    for (const command of [selectMentionBefore, deleteMentionBefore, mentionBeforeToText]) apply(extension, doc(p("hi<a> ", mention(ada))), command, null);
  });
});
