import type { DecorationAttrs } from "prosemirror-view";

/** Who a collaborator is, as their caret shows it. */
export interface CollaboratorIdentity {
  /** Stable for as long as they are here: a client, peer or connection id. */
  id: string;
  /** The name on their caret. */
  name: string;
  /** Their caret's and selection's color: any CSS color. */
  color: string;
}

/** `user` as a collaborator with id `id`, named `User <label>` and drawn orange when it says nothing. */
export const identify = (id: string, user: { name?: string; color?: string } | undefined, label = id.slice(0, 6)): CollaboratorIdentity => ({
  id,
  name: user?.name ?? `User ${label}`,
  color: user?.color ?? "#ffa500",
});

/**
 * Another person's caret: a line in their color with their name above it. The whole caret is
 * `aria-hidden`, so a screen reader neither reads the name as part of the text nor announces moves.
 *
 * ```html
 * <span data-slot="collaborator-caret" data-collaborator="ada" style="--editor-collab-color: #2383e2" aria-hidden="true">
 *   <span data-slot="collaborator-label">Ada</span>
 * </span>
 * ```
 *
 * The label has `data-idle` while they haven't moved for a while; the styles hide it then, and show
 * it again on hover.
 */
export function createCaret(
  { id, name, color }: CollaboratorIdentity,
  { idle = false, ownerDocument }: { idle?: boolean; ownerDocument: Document },
): HTMLElement {
  const caret = ownerDocument.createElement("span");
  caret.setAttribute("data-slot", "collaborator-caret");
  caret.setAttribute("data-collaborator", id);
  caret.setAttribute("aria-hidden", "true");
  caret.style.setProperty("--editor-collab-color", color);
  if (idle) caret.setAttribute("data-idle", "");
  const label = ownerDocument.createElement("span");
  label.setAttribute("data-slot", "collaborator-label");
  label.textContent = name;
  // Word joiners keep the caret on the line of the text beside it.
  caret.append("⁠", label, "⁠");
  return caret;
}

/** The attributes of another person's selection: `data-collaborator-selection`, in their color. */
export function selectionAttrs({ id, color }: CollaboratorIdentity): DecorationAttrs {
  return { "data-collaborator-selection": "", "data-collaborator": id, style: `--editor-collab-color: ${color}` };
}

/** How long a collaborator who hasn't moved keeps their name shown, by default. */
export const DEFAULT_IDLE_AFTER = 3000;

/**
 * When each collaborator last moved, and the `data-idle` attribute on their carets that follows it.
 * A caret drawn while they are active shows its name; `idleAfter` ms after their last move, every
 * caret of theirs it drew gets `data-idle`. Drawing a caret only reads it: someone is first seen
 * where the plugins hear of them (`seen`), never while a caret is drawn.
 *
 * Each editor has its own, but an adapter's follows the people of one awareness and is shared by
 * the editors on it: its timers stop when the last of them lets go (`attach`).
 */
export class Activity {
  readonly #since = new Map<string, number>();
  readonly #timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** The carets drawn for each person, so a change of theirs needs no search of the editor. */
  readonly #carets = new Map<string, Set<HTMLElement>>();
  #views = 0;

  constructor(readonly idleAfter: number = DEFAULT_IDLE_AFTER) {}

  /** An editor uses it. The function returned lets go; when the last editor has, every timer stops. */
  attach(): () => void {
    this.#views++;
    let attached = true;
    return () => {
      if (!attached) return;
      attached = false;
      if (--this.#views) return;
      for (const timer of this.#timers.values()) clearTimeout(timer);
      this.#timers.clear();
      this.#carets.clear();
    };
  }

  /** A caret for them (`createCaret`) in `ownerDocument`, idle as they are now, which follows their activity from here on. */
  caret(identity: CollaboratorIdentity, ownerDocument: Document): HTMLElement {
    const caret = createCaret(identity, { idle: this.isIdle(identity.id), ownerDocument });
    let carets = this.#carets.get(identity.id);
    if (!carets) this.#carets.set(identity.id, (carets = new Set()));
    carets.add(caret);
    return caret;
  }

  /** They moved: show their name, and hide it `idleAfter` ms from now. */
  touch(id: string) {
    this.#since.set(id, Date.now());
    this.#mark(id, false);
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => {
        this.#timers.delete(id);
        this.#mark(id, true);
      }, this.idleAfter),
    );
  }

  /** They are here: someone not seen before has just arrived, so they count as moving. */
  seen(id: string) {
    if (!this.#since.has(id)) this.touch(id);
  }

  /** Whether their name is hidden. */
  isIdle(id: string): boolean {
    const since = this.#since.get(id);
    return since !== undefined && Date.now() - since >= this.idleAfter;
  }

  /** Someone left. */
  forget(id: string) {
    this.#since.delete(id);
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.#carets.delete(id);
  }

  #mark(id: string, idle: boolean) {
    const carets = this.#carets.get(id);
    if (!carets) return;
    // A caret the editor has drawn again since is let go.
    for (const caret of carets) {
      if (caret.isConnected) caret.toggleAttribute("data-idle", idle);
      else carets.delete(caret);
    }
  }
}
