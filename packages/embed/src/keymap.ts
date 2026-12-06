import { mediaKeys } from "@editor-components/media";
import { isCaptioned } from "./plugin";

/** @deprecated The keys come with `defineMediaBlock`; for plain ProseMirror, `mediaPlugins` from `@editor-components/media`. */
export const embedKeys = mediaKeys(isCaptioned);
