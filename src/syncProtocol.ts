export interface SyncOp {
  seq: number;
  type: 'set' | 'delete';
  key: string;
  value?: string;
}

export class SyncServer {
  private log: SyncOp[] = [];
  private state = new Map<string, string>();
  private keySeq = new Map<string, number>();

  append(ops: Array<{ type: 'set' | 'delete'; key: string; value?: string; baseSeq?: number }>): { accepted: SyncOp[]; conflicts: SyncOp[] } {
    const accepted: SyncOp[] = [];
    const conflicts: SyncOp[] = [];
    for (const op of ops) {
      if (op.baseSeq !== undefined && (this.keySeq.get(op.key) ?? 0) > op.baseSeq) {
        conflicts.push({ seq: this.keySeq.get(op.key) ?? 0, type: op.type,
                         key: op.key, value: op.value });
        continue;
      }
      const seq = this.log.length + 1;
      const full: SyncOp = { seq, type: op.type, key: op.key, value: op.value };
      this.log.push(full);
      this.keySeq.set(op.key, seq);
      if (op.type === 'set' && op.value !== undefined) this.state.set(op.key, op.value);
      else this.state.delete(op.key);
      accepted.push(full);
    }
    return { accepted, conflicts };
  }

  pull(sinceSeq: number): SyncOp[] {
    return this.log.filter((op) => op.seq > sinceSeq).map((o) => ({ ...o }));
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.state);
  }

  head(): number {
    return this.log.length;
  }
}

export type ConflictResolver = (key: string, local: string | undefined, remote: string | undefined) => string | undefined;

export class SyncClient {
  private replica = new Map<string, string>();
  private pending: Array<{ type: 'set' | 'delete'; key: string; value?: string; baseSeq: number }> = [];
  cursor = 0;
  private keyCursors = new Map<string, number>();

  constructor(
    private server: SyncServer,
    private resolveConflict: ConflictResolver = (_k, _local, remote) => remote,
  ) {}

  setLocal(key: string, value: string): void {
    this.replica.set(key, value);
    this.pending.push({ type: 'set', key, value,
                        baseSeq: this.keyCursors.get(key) ?? 0 });
  }

  deleteLocal(key: string): void {
    this.replica.delete(key);
    this.pending.push({ type: 'delete', key,
                        baseSeq: this.keyCursors.get(key) ?? 0 });
  }

  applyRemote(op: SyncOp): void {
    const localValue = this.replica.get(op.key);
    const remoteValue = op.type === 'delete' ? undefined : op.value;
    const known = this.keyCursors.get(op.key) ?? 0;
    if (known >= op.seq && localValue !== remoteValue) {
      const resolved = this.resolveConflict(op.key, localValue, remoteValue);
      if (resolved === undefined) this.replica.delete(op.key);
      else this.replica.set(op.key, resolved);
    } else if (op.type === 'delete') {
      this.replica.delete(op.key);
    } else if (op.value !== undefined) {
      this.replica.set(op.key, op.value);
    }
    this.keyCursors.set(op.key, Math.max(known, op.seq));
    this.cursor = Math.max(this.cursor, op.seq);
  }

  pull(): SyncOp[] {
    const ops = this.server.pull(this.cursor);
    for (const op of ops) this.applyRemote(op);
    return ops;
  }

  push(): { accepted: SyncOp[]; conflicts: SyncOp[] } {
    const queued = this.pending.splice(0);
    const result = this.server.append(queued);
    for (const op of result.accepted) {
      this.keyCursors.set(op.key, op.seq);
      this.cursor = Math.max(this.cursor, op.seq);
    }
    if (result.conflicts.length) this.pull();
    return result;
  }

  state(): Record<string, string> {
    return Object.fromEntries(this.replica);
  }
}
