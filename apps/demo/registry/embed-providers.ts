import type { EmbedProvider } from "@editor-components/embed";
import { codepen } from "@/components/ui/embed-provider-codepen";
import { figma } from "@/components/ui/embed-provider-figma";
import { googleMaps } from "@/components/ui/embed-provider-google-maps";
import { loom } from "@/components/ui/embed-provider-loom";
import { spotify } from "@/components/ui/embed-provider-spotify";
import { vimeo } from "@/components/ui/embed-provider-vimeo";
import { x } from "@/components/ui/embed-provider-x";
import { youtube } from "@/components/ui/embed-provider-youtube";

/**
 * Every provider recipe, in the order they're tried: `defineEmbed({ providers })`. Leave out the
 * sites you don't want, or add your own.
 */
export const providers: readonly EmbedProvider[] = [youtube, vimeo, loom, figma, codepen, googleMaps, spotify, x];
