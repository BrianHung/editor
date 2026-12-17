import { nodeSpecs } from "@editor-components/core";

/** Text, the inline content of every textblock. */
export const defineText = () => nodeSpecs.of({ text: { group: "inline" } });
