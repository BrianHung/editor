import { sharedConfig } from "../../vitest.shared";

export default sharedConfig({ test: { environment: "jsdom", poolOptions: { forks: { execArgv: ["--expose-gc"] } } } });
