// What the `/react` entry shares with the root, reached there as `#internal` (package.json `imports`). Not API.
import type { Collaborator } from "./plugin";

/** Whether two lists are the same people, in order, with the same names and colors; their cursors aside. */
export const samePeople = (a: readonly Collaborator[], b: readonly Collaborator[]) =>
  a.length === b.length &&
  a.every((c, i) => {
    const d = b[i];
    return !!d && c.id === d.id && c.name === d.name && c.color === d.color;
  });
