// The parts with nothing of the registry's and no CSS at all: no Tailwind, no classes, no look,
// no stylesheet. What editing needs (white-space, folds, the gap cursor) the editor sets on its
// elements. Typing, the `/` menu, the toolbar, folding, undo and focus all work; the roles and
// labels are the parts' own. e2e/unstyled.spec.ts checks it.
import { createRoot } from "react-dom/client";
import { Notes } from "./notes";

const CONTENT = `<p>Type here, or / for a block.</p><ul data-node="toggle-list"><li><p>Details</p><p>Folded away</p></li></ul>`;

function Unstyled() {
  return (
    <main>
      <h1>Unstyled</h1>
      <Notes defaultContent={CONTENT} />
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Unstyled />);
