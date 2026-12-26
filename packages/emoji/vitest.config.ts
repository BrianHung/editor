import { sharedConfig } from "../../vitest.shared";

export default sharedConfig({ test: { environment: "jsdom", setupFiles: ["./test/setup.ts"] } });
