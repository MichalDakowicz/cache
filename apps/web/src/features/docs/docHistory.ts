export interface Snapshot {
  lines: string[];
  row: number;
  col: number;
  /** The header and attachment lines; absent when the step cannot have changed them. */
  head?: string[];
  attach?: string[];
}

const TYPING_PAUSE = 800;
const LIMIT = 200;

/** Undo for the whole doc: typing within a short burst is one step, every structural edit is one. */
export class History {
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private typedAt = 0;

  /** Call with the state from before the change. */
  record(before: Snapshot, typing: boolean, now: number = Date.now()): void {
    const burst = typing && this.past.length > 0 && now - this.typedAt < TYPING_PAUSE;
    this.typedAt = typing ? now : 0;
    if (burst) return;
    this.past.push(before);
    if (this.past.length > LIMIT) this.past.shift();
    this.future = [];
  }

  /** The step just recorded opens a typing burst: the characters typed next belong to it. */
  typed(now: number = Date.now()): void {
    this.typedAt = now;
  }

  undo(now: Snapshot): Snapshot | null {
    const back = this.past.pop();
    if (!back) return null;
    this.future.push(now);
    this.typedAt = 0;
    return back;
  }

  redo(now: Snapshot): Snapshot | null {
    const forward = this.future.pop();
    if (!forward) return null;
    this.past.push(now);
    this.typedAt = 0;
    return forward;
  }
}
