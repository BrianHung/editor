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
export const identify = (
  id: string,
  user: { name?: string | undefined; color?: string | undefined } | undefined,
  label = id.slice(0, 6),
): CollaboratorIdentity => ({
  id,
  name: user?.name ?? `User ${label}`,
  color: user?.color ?? "#ffa500",
});

/**
 * Another person's caret: an `aria-hidden` line in their color with their name, the label getting
 * `data-idle` while they are idle.
 */
export function createCaret(
  { id, name, color }: CollaboratorIdentity,
  { idle = false, ownerDocument }: { idle?: boolean | undefined; ownerDocument: Document },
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

/** When each collaborator last moved, and the `data-idle` it puts on their carets `idleAfter` ms after it. */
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
    this.hold(caret);
    return caret;
  }

  /** Have a caret drawn elsewhere (by `createCaret`) follow its person's activity. */
  hold(caret: HTMLElement) {
    const id = caret.getAttribute("data-collaborator");
    if (id === null) return;
    let carets = this.#carets.get(id);
    if (!carets) this.#carets.set(id, (carets = new Set()));
    carets.add(caret);
    const idle = this.isIdle(id);
    caret.toggleAttribute("data-idle", idle);
    // Their name is shown with no timer to hide it when every editor let go since they moved.
    const since = this.#since.get(id);
    if (!idle && since !== undefined && !this.#timers.has(id)) this.#hideAfter(id, since + this.idleAfter - Date.now());
  }

  /** They moved: show their name, and hide it `idleAfter` ms from now. */
  touch(id: string) {
    this.#since.set(id, Date.now());
    this.#mark(id, false);
    this.#hideAfter(id, this.idleAfter);
  }

  #hideAfter(id: string, ms: number) {
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => {
        this.#timers.delete(id);
        this.#mark(id, true);
      }, ms),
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
