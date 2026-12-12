// jsdom has no CSS.escape, which React Aria uses to find an option by its key.
if (!globalThis.CSS?.escape) {
  Object.assign((globalThis.CSS ??= {} as typeof CSS), { escape: (value: string) => value.replace(/[^\w-]/g, (c) => `\\${c}`) });
}
