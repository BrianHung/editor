import { sharedConfig } from "../../vitest.shared";

export default sharedConfig({ test: { environment: "jsdom", setupFiles: ["../test-utils/src/pointer-event.ts"] } });
