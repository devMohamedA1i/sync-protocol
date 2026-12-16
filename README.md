# rt-sync-protocol

Pull/push delta-sync protocol client with cursor checkpoints, pending-op queues, and conflict-resolution hooks. A TypeScript package for realtime sync, state machines, and presence that runs locally, with a test suite designed to pass completely offline.

## Problem

Offline-first sync needs resumable pulls and honest conflict handling. This client checkpoints a server cursor, pushes pending ops with base sequences, and reconciles conflicts via a resolver hook.

## Quickstart

1. Install:

```bash
npm install
```

2. Use it:

```ts
import { SyncServer, SyncClient } from 'rt-sync-protocol';

const server = new SyncServer();
const client = new SyncClient(server);
client.pull();
```

3. Run checks:

```bash
npm run lint && npm test && npm run build
```

## Architecture

The server is an append-only op log with per-key sequence tracking; pushes conflict when the key advanced past the client's base. Pulls apply ops in order, invoking the resolver when a local edit collides.

## Usage

```ts
import { SyncClient } from 'rt-sync-protocol';

client.setLocal('doc', 'draft');
client.push();
```

## License

Apache-2.0. See [LICENSE](LICENSE).
