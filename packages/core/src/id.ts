/**
 * 12 random hex characters, from `getRandomValues`, which works on plain-http pages too, where
 * `randomUUID` doesn't: an id for a block, a suggestion or an upload.
 */
export const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");
