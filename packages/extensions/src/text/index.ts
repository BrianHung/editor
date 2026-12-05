import { defineNodes } from "@editor-components/core";

/** Text, the inline content of every textblock. */
export const defineText = () => defineNodes({ text: { group: "inline" } });
