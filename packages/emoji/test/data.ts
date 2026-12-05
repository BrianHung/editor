import { createEmojiStore } from "@editor-components/emoji";
import data from "@emoji-components/data/en/iamcal.json";

/** A store with the English dataset in hand, so it is ready at once and needs no network. */
export const emojiStore = () => createEmojiStore({ data, defaultFrequents: {}, deferStorage: true });
