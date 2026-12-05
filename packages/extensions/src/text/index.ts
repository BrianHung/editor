import { defineNodeSpec } from "@editor-components/core";

/** Text, the inline content of every textblock. */
export const defineText = () => defineNodeSpec({ name: "text", group: "inline" });
