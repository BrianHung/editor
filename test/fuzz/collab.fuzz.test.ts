import { fuzz } from "./kit";
import { automerge, executeCollab, generateCollab, loro, yjs } from "./collab";

for (const binding of [yjs, loro, automerge])
  for (const count of [2, 3])
    fuzz(`${count} ${binding.name} peers converge, and each one's undo takes back only its own edits`, {
      runs: 30,
      generate: generateCollab,
      execute: (actions) => executeCollab(binding, count, actions),
    });
