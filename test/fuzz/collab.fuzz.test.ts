import { fuzz } from "./kit";
import { automerge, executeCollab, generateCollab, generatePageCollab, loro, loroPage, yjs, yjsPage } from "./collab";

for (const binding of [yjs, loro, automerge])
  for (const count of [2, 3])
    fuzz(`${count} ${binding.name} peers converge, and each one's undo takes back only its own edits`, {
      runs: 120,
      generate: generateCollab,
      execute: (actions) => executeCollab(binding, count, actions),
    });

// Flat lists with plain items, suggestions and comments, merged: the page converges, and holds its invariants.
for (const binding of [yjsPage, loroPage])
  fuzz(`3 ${binding.name} peers converge with suggestions, comments and plain items`, {
    runs: 120,
    generate: generatePageCollab,
    execute: (actions) => executeCollab(binding, 3, actions),
  });
