// The undo and redo branches of prosemirror-history 1.5, by Marijn Haverbeke (MIT), as they are.
// `history.ts` changes only how edits are grouped into undo steps.
//
// A history isn't a way back to an earlier state, since changes can apply without going into it (a
// peer's). Each branch keeps items: each has a position map, which moves the changes below it to
// the current document, and may have a step, an inverted change to undo. An item with a step and a
// selection bookmark starts an event, which is undone or redone at once.
import RopeSequence from "rope-sequence";
import { Mapping, type Step, type StepMap, type Transform } from "prosemirror-transform";
import type { EditorState, SelectionBookmark, Transaction } from "prosemirror-state";

/** Past this many map-only items, a rebase compresses the branch. */
const maxEmptyItems = 500;
/** How far past its depth a branch grows before its oldest events are cut, so it isn't cut on every event. */
const depthOverflow = 20;

/** One step of a branch: a map, and maybe the inverted step and the selection its event started at. */
export class Item {
  constructor(
    /** The step's (forward) map. */
    readonly map: StepMap,
    /** The inverted step, or none for a change that went in outside the history. */
    readonly step?: Step | undefined,
    /** Set on the item that starts an event: the selection before the event's first step. */
    readonly selection?: SelectionBookmark | undefined,
    /** For an item that inverts an earlier map on the stack, how far back that one is. */
    readonly mirrorOffset?: number | undefined,
  ) {}

  merge(other: Item): Item | undefined {
    if (this.step && other.step && !other.selection) {
      const step = other.step.merge(this.step);
      if (step) return new Item(step.getMap().invert(), step, this.selection);
    }
    return undefined;
  }
}

/** What popping an event off a branch gives: its steps applied, the branch without it, and its selection. */
interface Popped {
  remaining: Branch;
  transform: Transaction;
  selection: SelectionBookmark;
}

/** The undo or the redo branch. */
export class Branch {
  constructor(
    readonly items: RopeSequence<Item>,
    readonly eventCount: number,
  ) {}

  static empty = new Branch(RopeSequence.empty, 0);

  /** Pop the latest event off the branch and apply it, in a transaction on `state`. */
  popEvent(state: EditorState, preserveItems: boolean): Popped | null {
    if (this.eventCount === 0) return null;
    let end = this.items.length;
    for (; ; end--) {
      if (this.items.get(end - 1).selection) {
        --end;
        break;
      }
    }
    let remap: Mapping | undefined;
    let mapFrom = 0;
    if (preserveItems) {
      remap = this.remapping(end, this.items.length);
      mapFrom = remap.maps.length;
    }
    const transform = state.tr;
    let selection: SelectionBookmark | undefined;
    let remaining: Branch | undefined;
    const addAfter: Item[] = [];
    const addBefore: Item[] = [];
    // biome-ignore lint/suspicious/useIterableCallbackReturn: a rope's forEach stops where its callback returns false.
    this.items.forEach(
      (item, i) => {
        if (!item.step) {
          if (!remap) {
            remap = this.remapping(end, i + 1);
            mapFrom = remap.maps.length;
          }
          mapFrom--;
          addBefore.push(item);
          return;
        }
        if (remap) {
          addBefore.push(new Item(item.map));
          const step = item.step.map(remap.slice(mapFrom));
          let map: StepMap | undefined;
          if (step && transform.maybeStep(step).doc) {
            map = transform.mapping.maps[transform.mapping.maps.length - 1];
            if (map) addAfter.push(new Item(map, undefined, undefined, addAfter.length + addBefore.length));
          }
          mapFrom--;
          if (map) remap.appendMap(map, mapFrom);
        } else {
          transform.maybeStep(item.step);
        }
        if (item.selection) {
          selection = remap ? item.selection.map(remap.slice(mapFrom)) : item.selection;
          remaining = new Branch(this.items.slice(0, end).append(addBefore.reverse().concat(addAfter)), this.eventCount - 1);
          return false;
        }
        return undefined;
      },
      this.items.length,
      0,
    );
    return remaining && selection ? { remaining, transform, selection } : null;
  }

  /** This branch with `transform`'s steps added, inverted; `selection` starts a new event. */
  addTransform(transform: Transform, selection: SelectionBookmark | undefined, depth: number, preserveItems: boolean): Branch {
    const newItems: Item[] = [];
    let eventCount = this.eventCount;
    let oldItems = this.items;
    let lastItem: Item | null = !preserveItems && oldItems.length ? oldItems.get(oldItems.length - 1) : null;
    let start = selection;
    for (let i = 0; i < transform.steps.length; i++) {
      const step = transform.steps[i]?.invert(transform.docs[i] ?? transform.doc);
      const map = transform.mapping.maps[i];
      if (!step || !map) continue;
      let item = new Item(map, step, start);
      const merged = lastItem?.merge(item);
      if (merged) {
        item = merged;
        if (i) newItems.pop();
        else oldItems = oldItems.slice(0, oldItems.length - 1);
      }
      newItems.push(item);
      if (start) {
        eventCount++;
        start = undefined;
      }
      if (!preserveItems) lastItem = item;
    }
    const overflow = eventCount - depth;
    if (overflow > depthOverflow) {
      oldItems = cutOffEvents(oldItems, overflow);
      eventCount -= overflow;
    }
    return new Branch(oldItems.append(newItems), eventCount);
  }

  remapping(from: number, to: number): Mapping {
    const maps = new Mapping();
    this.items.forEach(
      (item, i) => {
        const mirrorPos = item.mirrorOffset != null && i - item.mirrorOffset >= from ? maps.maps.length - item.mirrorOffset : undefined;
        maps.appendMap(item.map, mirrorPos);
      },
      from,
      to,
    );
    return maps;
  }

  addMaps(array: readonly StepMap[]): Branch {
    if (this.eventCount === 0) return this;
    return new Branch(this.items.append(array.map((map) => new Item(map))), this.eventCount);
  }

  /**
   * This branch after a collaboration module rebased this editor's unconfirmed steps over a peer's:
   * the rebased steps' inverses in place of the old ones, and the peer's maps below them.
   */
  rebased(rebasedTransform: Transform, rebasedCount: number): Branch {
    if (!this.eventCount) return this;
    const count = Math.min(this.items.length, rebasedCount);
    const rebasedItems: Item[] = [];
    const start = this.items.length - count;
    const { mapping } = rebasedTransform;
    let newUntil = rebasedTransform.steps.length;
    let eventCount = this.eventCount;
    this.items.forEach((item) => {
      if (item.selection) eventCount--;
    }, start);
    let iRebased = count;
    this.items.forEach((item) => {
      const pos = mapping.getMirror(--iRebased);
      if (pos == null) return;
      newUntil = Math.min(newUntil, pos);
      const map = mapping.maps[pos];
      if (!map) return;
      const rebasedStep = rebasedTransform.steps[pos];
      if (item.step && rebasedStep) {
        const step = rebasedStep.invert(rebasedTransform.docs[pos] ?? rebasedTransform.doc);
        const selection = item.selection?.map(mapping.slice(iRebased + 1, pos));
        if (selection) eventCount++;
        rebasedItems.push(new Item(map, step, selection));
      } else {
        rebasedItems.push(new Item(map));
      }
    }, start);
    const newMaps: Item[] = [];
    for (let i = count; i < newUntil; i++) {
      const map = mapping.maps[i];
      if (map) newMaps.push(new Item(map));
    }
    const items = this.items.slice(0, start).append(newMaps).append(rebasedItems);
    const branch = new Branch(items, eventCount);
    return branch.emptyItemCount() > maxEmptyItems ? branch.compress(this.items.length - rebasedItems.length) : branch;
  }

  emptyItemCount(): number {
    let count = 0;
    this.items.forEach((item) => {
      if (!item.step) count++;
    });
    return count;
  }

  /**
   * This branch without its map-only items, which a peer's changes pile up, below `upto`: `rebased`
   * needs the items above it as they are, to match them to the rebased steps.
   */
  compress(upto = this.items.length): Branch {
    const remap = this.remapping(0, upto);
    let mapFrom = remap.maps.length;
    const items: Item[] = [];
    let events = 0;
    this.items.forEach(
      (item, i) => {
        if (i >= upto) {
          items.push(item);
          if (item.selection) events++;
        } else if (item.step) {
          const step = item.step.map(remap.slice(mapFrom));
          const map = step?.getMap();
          mapFrom--;
          if (map) remap.appendMap(map, mapFrom);
          if (step && map) {
            const selection = item.selection?.map(remap.slice(mapFrom));
            if (selection) events++;
            const newItem = new Item(map.invert(), step, selection);
            const last = items.length - 1;
            const merged = items.length ? items[last]?.merge(newItem) : undefined;
            if (merged) items[last] = merged;
            else items.push(newItem);
          }
        } else if (item.map) {
          mapFrom--;
        }
      },
      this.items.length,
      0,
    );
    return new Branch(RopeSequence.from(items.reverse()), events);
  }
}

/** `items` from its `n`th event on, the oldest `n` cut off. */
function cutOffEvents(items: RopeSequence<Item>, n: number): RopeSequence<Item> {
  let cutPoint = 0;
  let left = n;
  // biome-ignore lint/suspicious/useIterableCallbackReturn: a rope's forEach stops where its callback returns false.
  items.forEach((item, i) => {
    if (item.selection && left-- === 0) {
      cutPoint = i;
      return false;
    }
    return undefined;
  });
  return items.slice(cutPoint);
}
