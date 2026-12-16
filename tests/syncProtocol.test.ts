import { describe, expect, it } from 'vitest';
import { SyncClient, SyncServer } from '../src/syncProtocol';

describe('delta sync protocol', () => {
  it('pulls remote changes with a cursor checkpoint', () => {
    const server = new SyncServer();
    server.append([{ type: 'set', key: 'a', value: '1' }]);
    const client = new SyncClient(server);
    const ops = client.pull();
    expect(ops).toHaveLength(1);
    expect(client.state()).toEqual({ a: '1' });
    expect(client.pull()).toEqual([]);
    server.append([{ type: 'set', key: 'b', value: '2' }]);
    client.pull();
    expect(client.state()).toEqual({ a: '1', b: '2' });
  });

  it('pushes local edits and detects conflicts', () => {
    const server = new SyncServer();
    const alice = new SyncClient(server);
    const bob = new SyncClient(server);
    alice.setLocal('doc', 'alice-v1');
    alice.push();
    bob.pull();
    bob.setLocal('doc', 'bob-v1');
    alice.setLocal('doc', 'alice-v2');
    alice.push();
    const result = bob.push();
    expect(result.conflicts).toHaveLength(1);
    // bob pulled alice's newer value during push reconciliation
    expect(bob.state().doc).toBe('alice-v2');
    expect(server.snapshot().doc).toBe('alice-v2');
  });
});
