import { testApi } from "@editor-components/test-utils/api";

// Every entry point's names and signatures: a change fails until the snapshot is updated on purpose.
testApi(import.meta.dirname);
