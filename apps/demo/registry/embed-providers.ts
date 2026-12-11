import type { EmbedProvider } from "@editor-components/embed";
import { codepen } from "./embed-provider-codepen";
import { figma } from "./embed-provider-figma";
import { googleMaps } from "./embed-provider-google-maps";
import { loom } from "./embed-provider-loom";
import { spotify } from "./embed-provider-spotify";
import { vimeo } from "./embed-provider-vimeo";
import { x } from "./embed-provider-x";
import { youtube } from "./embed-provider-youtube";

/**
 * Every provider recipe, in the order they're tried: `defineEmbed({ providers })`. Leave out the
 * sites you don't want, or add your own. The recipes are plain TypeScript with no import but
 * `EmbedProvider`'s type, beside this file: copy the folder anywhere, shadcn app or not.
 */
export const providers: readonly EmbedProvider[] = [youtube, vimeo, loom, figma, codepen, googleMaps, spotify, x];
