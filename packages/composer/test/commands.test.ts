import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { composer } from "../src";

const extension = union(composer(), basicSetup());
const { doc, p, ul, li } = tagged(extension);

describe("newLine", () => {
  test("splits the paragraph at the cursor", () => apply(extension, doc(p("on<a>e")), composer.newLine, doc(p("on"), p("<a>e"))));

  test("starts the next item in a list", () => apply(extension, doc(ul(li(p("one<a>")))), composer.newLine, doc(ul(li(p("one")), li(p("<a>"))))));

  test("continueListOnSend leaves the list from an empty item", () => {
    const listed = union(extension, composer.continueListOnSend());
    apply(listed, doc(ul(li(p("one")), li(p("<a>")))), composer.newLine, doc(ul(li(p("one"))), p("<a>")));
  });
});

describe("addAttachments", () => {
  test("fails in a box without a tray", () => apply(extension, doc(p("<a>")), composer.addAttachments([new File(["a"], "a.txt")]), null));
});
