import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { typography } from "../src/typography";
import { basicSetup } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content: Parameters<typeof setup>[1] = ({ doc, p }) => doc(p())) => (current = setup(union(basicSetup(), typography()), content));

describe("Markdown as you type", () => {
  test("~text~ strikes; arrows and signs replace their pairs", () => {
    // ~text~ strikes, and arrows and signs replace their pairs, leaving --- for a divider
    const { doc, type, select } = page();
    select(1);
    type("~gone~ a->b <- 1>=0 x!=y a--b");
    expect(doc()).toBe('doc(paragraph(strike("gone"), " a→b ← 1≥0 x≠y a—b"))');
    const divider = page();
    divider.select(1);
    divider.type("---");
    expect(divider.doc()).toBe("doc(horizontal_rule, paragraph)");
  });
});
