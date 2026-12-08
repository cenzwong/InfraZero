import { describe, expect, it } from "vitest";
import type { PlaylistDelta } from "../examples/remote-frame/playlist.js";
import {
  applyPlaylistDelta,
  createEmptyPlaylist,
} from "../examples/remote-frame/playlist.js";
import { createFrameStore } from "../examples/remote-frame/asset-store.js";
import {
  createFrameRecovery,
  createFrameSessionGate,
} from "../examples/remote-frame/recovery.js";

type StoreData = Map<string, Record<string, unknown>>;

class Request {
  result?: unknown;
  error?: Error;
  onsuccess?: () => void;
  onerror?: () => void;
  onupgradeneeded?: () => void;
}

class Transaction {
  readonly stores = new Map<string, StoreData>();
  oncomplete?: () => void;
  onabort?: () => void;
  error?: Error;
  pending = 0;
  aborted = false;
  finishing = false;

  constructor(
    private readonly database: Database,
    names: string[],
    readonly mode: "readonly" | "readwrite",
  ) {
    for (const name of names) {
      const source = database.stores.get(name) ?? new Map();
      this.stores.set(name, mode === "readwrite" ? cloneMap(source) : source);
    }
  }

  objectStore(name: string) {
    const data = this.stores.get(name);
    if (!data) throw new Error(`Missing store: ${name}`);
    return {
      get: (key: string) => this.schedule(() => data.get(key)),
      put: (value: Record<string, unknown>) =>
        this.schedule(() => {
          if (this.mode !== "readwrite") throw new Error("Readonly store");
          const key = name === "assets" ? value.assetId : value.key;
          data.set(String(key), structuredClone(value));
          return key;
        }),
      delete: (key: string) => this.schedule(() => data.delete(key)),
    };
  }

  abort(error = new Error("Aborted")) {
    if (this.aborted) return;
    this.aborted = true;
    this.error = error;
    setTimeout(() => this.onabort?.(), 0);
  }

  private schedule(action: () => unknown) {
    const request = new Request();
    this.pending += 1;
    setTimeout(() => {
      if (this.aborted) return;
      try {
        request.result = action();
        request.onsuccess?.();
      } catch (error) {
        request.error =
          error instanceof Error ? error : new Error(String(error));
        request.onerror?.();
        this.abort(request.error);
      } finally {
        this.pending -= 1;
        this.finishWhenIdle();
      }
    }, 0);
    return request;
  }

  private finishWhenIdle() {
    if (this.pending !== 0 || this.aborted || this.finishing) return;
    this.finishing = true;
    setTimeout(() => {
      this.finishing = false;
      if (this.pending !== 0 || this.aborted) return;
      if (this.mode === "readwrite") {
        for (const [name, data] of this.stores)
          this.database.stores.set(name, data);
      }
      this.oncomplete?.();
    }, 0);
  }
}

class Database {
  readonly stores = new Map<string, StoreData>();
  readonly objectStoreNames = {
    contains: (name: string) => this.stores.has(name),
  };
  createObjectStore(name: string) {
    this.stores.set(name, new Map());
  }
  transaction(names: string[], mode: "readonly" | "readwrite") {
    return new Transaction(this, names, mode);
  }
  close() {}
}

class IndexedDBFake {
  readonly database = new Database();
  open() {
    const request = new Request();
    setTimeout(() => {
      request.result = this.database;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    }, 0);
    return request;
  }
}

function cloneMap(source: StoreData): StoreData {
  return new Map(
    [...source].map(([key, value]) => [key, structuredClone(value)]),
  );
}

const delta = (
  baseRevision: number,
  operationId: string,
  itemId: string,
): PlaylistDelta => ({
  type: "delta" as const,
  operationId,
  baseRevision,
  revision: baseRevision + 1,
  operation: {
    kind: "add",
    item: {
      id: itemId,
      kind: "url",
      url: `https://example.test/${itemId}.jpg`,
    },
  },
});

function createStore(databaseName: string) {
  const fake = new IndexedDBFake();
  const store = createFrameStore({
    indexedDBFactory: fake as unknown as IDBFactory,
    databaseName,
  });
  return { fake, store };
}

describe("photo-frame recovery", () => {
  it("restores the committed revision and makes a replayed operation idempotent", async () => {
    const { store } = createStore("recovery-reload");
    const initial = applyPlaylistDelta(
      createEmptyPlaylist(),
      delta(0, "op-1", "one"),
    );
    await store.commit(initial);

    const recovered = createFrameRecovery(store);
    const loaded = await recovered.load();
    expect(loaded.revision).toBe(1);
    expect(loaded.items).toEqual(initial.items);
    expect(recovered.compareRevision(1)).toEqual({
      status: "current",
      localRevision: 1,
    });
    expect(recovered.compareRevision(3)).toEqual({
      status: "snapshot-required",
      localRevision: 1,
      remoteRevision: 3,
    });
    expect(recovered.compareRevision(0)).toEqual({
      status: "remote-behind",
      localRevision: 1,
      remoteRevision: 0,
    });
    expect(await recovered.applyDelta(delta(0, "op-1", "one"))).toMatchObject({
      status: "duplicate",
    });
    expect((await store.readCommitted())?.revision).toBe(1);
    await store.close();
  });

  it("requests a full snapshot for a missing base and replaces divergent state", async () => {
    const { store } = createStore("recovery-snapshot");
    const recovered = createFrameRecovery(store);
    expect(await recovered.applyDelta(delta(2, "op-3", "three"))).toEqual({
      status: "snapshot-required",
      revision: 0,
    });
    expect(recovered.getState().revision).toBe(0);
    const snapshot = {
      type: "snapshot" as const,
      revision: 4,
      items: [
        {
          id: "four",
          kind: "url" as const,
          url: "https://example.test/four.jpg",
        },
      ],
    };
    expect(await recovered.applySnapshot(snapshot)).toMatchObject({
      status: "committed",
      state: { revision: 4, items: snapshot.items },
    });
    expect((await store.readCommitted())?.revision).toBe(4);
    await store.close();
  });

  it("aborts a pending old-session commit when a replacement session activates", async () => {
    const { store } = createStore("recovery-stale-session");
    const prior = applyPlaylistDelta(
      createEmptyPlaylist(),
      delta(0, "op-1", "one"),
    );
    await store.commit(prior);
    const gate = createFrameSessionGate(store);
    const oldSession = gate.activate();
    const pending = oldSession.commit(
      applyPlaylistDelta(prior, delta(1, "op-2", "two")),
    );
    const currentSession = gate.activate();
    await expect(pending).rejects.toMatchObject({ code: "stale-session" });
    expect(oldSession.isCurrent).toBe(false);
    expect(currentSession.isCurrent).toBe(true);
    expect((await store.readCommitted())?.revision).toBe(1);
    gate.close();
    await store.close();
  });

  it("releases subscriptions, timers, object URLs, buffers and peers on close", () => {
    const { store } = createStore("recovery-cleanup");
    const gate = createFrameSessionGate(store);
    const session = gate.activate();
    const calls: string[] = [];
    const bytes = new Uint8Array([1, 2, 3]);
    session.trackSubscription(() => calls.push("subscription"));
    session.trackTimer(17, (id) => calls.push(`timer:${id}`));
    session.trackObjectURL("blob:frame", (url) => calls.push(`url:${url}`));
    session.trackBuffer(bytes);
    session.trackPeer({ close: () => calls.push("peer") });
    session.close();
    expect([...bytes]).toEqual([0, 0, 0]);
    expect(calls).toEqual([
      "peer",
      "url:blob:frame",
      "timer:17",
      "subscription",
    ]);
    expect(session.signal.aborted).toBe(true);
    gate.close();
    void store.close();
  });
});
