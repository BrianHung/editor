import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { convertEmbed, embed, type EmbedProvider, setEmbedAttrs } from "../src";
import { pasteAs } from "../src/commands";

const player: EmbedProvider = {
  name: "player",
  title: "Player",
  match: (url) => (url.hostname === "video.example" ? { src: `https://player.example${url.pathname}`, aspectRatio: 16 / 9 } : null),
  sandbox: ["allow-scripts"],
};
const VIDEO = "https://video.example/v/abc";
// A block last on the page gets a line after it, to type on.
const extension = union(basicSetup(), embed({ providers: [player] }));
const builders = tagged(extension);
const { doc, p } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const embedValue = need("embed");
const bookmark = need("bookmark");
const framed = { url: VIDEO, aspectRatio: 16 / 9 };

describe("pasteAs", () => {
  /** The link pasted as the whole of the line after "Intro". */
  const pasted = { from: 8, to: 8 + VIDEO.length, url: VIDEO };

  test("turns a link alone on its line into an embed", () =>
    apply(extension, doc(p("Intro"), p(VIDEO)), pasteAs("embed", pasted), doc(p("Intro"), embedValue(framed), p())));

  test("turns a link alone on its line into a bookmark", () =>
    apply(extension, doc(p("Intro"), p(VIDEO)), pasteAs("bookmark", pasted), doc(p("Intro"), bookmark({ url: VIDEO }), p())));

  test("fails for a link that shares its line", () => apply(extension, doc(p("Intro"), p(`${VIDEO} more`)), pasteAs("bookmark", pasted), null));

  test("fails to embed a link no provider takes", () =>
    apply(extension, doc(p("Intro"), p("https://other.example/")), pasteAs("embed", { from: 8, to: 30, url: "https://other.example/" }), null));
});

describe("convertEmbed", () => {
  test("turns an embed into a bookmark of its link, keeping its caption", () =>
    apply(extension, doc(embedValue(framed, "Caption")), convertEmbed("bookmark", 0), doc(bookmark({ url: VIDEO }, "Caption"), p())));

  test("turns a bookmark into an embed its provider frames", () =>
    apply(extension, doc(bookmark({ url: VIDEO })), convertEmbed("embed", 0), doc(embedValue(framed), p())));

  test("fails for a link no provider frames, or a block of the kind already", () => {
    apply(extension, doc(bookmark({ url: "https://other.example/" })), convertEmbed("embed", 0), null);
    apply(extension, doc(embedValue(framed)), convertEmbed("embed", 0), null);
    // Without a position, the selected block; with none selected, nothing.
    apply(extension, doc(p("<a>")), convertEmbed("embed"), null);
  });
});

describe("setEmbedAttrs", () => {
  test("sets the selected block's attributes, but never its link", () =>
    apply(
      extension,
      doc("<a>", embedValue(framed)),
      setEmbedAttrs({ align: "start", url: "https://elsewhere.example/" } as never),
      doc(embedValue({ ...framed, align: "start" })),
    ));

  test("fails outside an embed or a bookmark", () => apply(extension, doc(p("<a>x")), setEmbedAttrs({ align: "start" }), null));
});
