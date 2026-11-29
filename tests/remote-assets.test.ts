import { describe, expect, it } from "vitest";
import { createInProcessTransportPair } from "../src/index.js";
import {
  createFrameStore,
  createPhotoAssetTransfer,
  MAX_PHOTO_BYTES,
  MAX_STORED_PHOTO_BYTES,
  PHOTO_ASSET_CAPABILITY,
  validateImageBytes,
  validateReceivedAssets,
} from "../examples/remote-frame/asset-store.js";

type RequestLike = {
  result?: unknown;
  error?: Error;
  onsuccess?: () => void;
  onerror?: () => void;
  onupgradeneeded?: () => void;
};
type StoreData = Map<string, Record<string, unknown>>;

class FakeRequest implements RequestLike {
  result?: unknown;
  error?: Error;
  onsuccess?: () => void;
  onerror?: () => void;
  onupgradeneeded?: () => void;
}

class FakeTransaction {
  readonly stores = new Map<string, StoreData>();
  oncomplete?: () => void;
  onabort?: () => void;
  onerror?: () => void;
  error?: Error;
  pending = 0;
  aborted = false;
  finishScheduled = false;

  constructor(
    private readonly database: FakeDatabase,
    storeNames: string[],
    readonly mode: "readonly" | "readwrite",
  ) {
    for (const name of storeNames) {
      const original = database.stores.get(name) ?? new Map();
      this.stores.set(
        name,
        mode === "readwrite" ? structuredCloneMap(original) : original,
      );
    }
  }

  objectStore(name: string) {
    const store = this.stores.get(name);
    if (!store) throw new Error(`Unknown fake store: ${name}`);
    return {
      get: (key: string) => this.request(() => store.get(key)),
      put: (value: Record<string, unknown>) =>
        this.request(() => {
          if (this.mode !== "readwrite")
            throw new Error("Readonly transaction");
          if (this.database.failNextPlaylistPut && name === "playlist") {
            this.database.failNextPlaylistPut = false;
            this.abort(new Error("Quota exceeded"));
            return undefined;
          }
          const keyPath = name === "assets" ? "assetId" : "key";
          store.set(String(value[keyPath]), structuredClone(value));
          return value[keyPath];
        }),
      delete: (key: string) =>
        this.request(() => {
          if (this.mode !== "readwrite")
            throw new Error("Readonly transaction");
          store.delete(key);
          return undefined;
        }),
    };
  }

  abort(error = new Error("Transaction aborted")) {
    if (this.aborted) return;
    this.aborted = true;
    this.error = error;
    setTimeout(() => this.onabort?.(), 0);
  }

  private request(action: () => unknown): FakeRequest {
    const request = new FakeRequest();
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
        this.scheduleFinish();
      }
    }, 0);
    return request;
  }

  private scheduleFinish() {
    if (this.finishScheduled || this.pending !== 0 || this.aborted) return;
    this.finishScheduled = true;
    setTimeout(() => {
      this.finishScheduled = false;
      if (this.pending !== 0 || this.aborted) return;
      if (this.mode === "readwrite") {
        for (const [name, store] of this.stores)
          this.database.stores.set(name, store);
      }
      this.oncomplete?.();
    }, 0);
  }
}

class FakeDatabase {
  readonly stores = new Map<string, StoreData>();
  failNextPlaylistPut = false;
  readonly objectStoreNames = {
    contains: (name: string) => this.stores.has(name),
  };

  createObjectStore(name: string, options: { keyPath: string }) {
    void options;
    this.stores.set(name, new Map());
  }

  transaction(names: string[], mode: "readonly" | "readwrite") {
    return new FakeTransaction(this, names, mode);
  }

  close() {}
}

class FakeIndexedDB {
  readonly database = new FakeDatabase();
  open() {
    const request = new FakeRequest();
    setTimeout(() => {
      request.result = this.database;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    }, 0);
    return request;
  }
}

function structuredCloneMap(source: StoreData): StoreData {
  return new Map(
    [...source].map(([key, value]) => [key, structuredClone(value)]),
  );
}

function authorizedSession() {
  return {
    assertAuthorized: (capability: string) => {
      if (capability !== PHOTO_ASSET_CAPABILITY)
        throw new Error("not authorized");
    },
  };
}

const jpeg = (length = 4) => {
  const bytes = new Uint8Array(length);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
};

describe("photo-frame asset handling", () => {
  it("accepts exactly 16 MiB and rejects one byte over before transfer", () => {
    expect(validateImageBytes(jpeg(MAX_PHOTO_BYTES))).toBe("image/jpeg");
    expect(() => validateImageBytes(jpeg(MAX_PHOTO_BYTES + 1))).toThrow(
      /16 MiB/,
    );
  });

  it("rejects unsupported media and corrupted transfer digests", async () => {
    expect(() => validateImageBytes(new Uint8Array([1, 2, 3, 4]))).toThrow(
      /Only JPEG/,
    );
    await expect(
      validateReceivedAssets([
        {
          assetId: "photo-1",
          bytes: jpeg(),
          mediaType: "image/jpeg",
          size: 4,
          sha256: "0".repeat(64),
        },
      ]),
    ).rejects.toMatchObject({ code: "integrity-mismatch" });
  });

  it("transfers a validated image and atomically commits its playlist reference", async () => {
    const [senderConnection, receiverConnection] =
      createInProcessTransportPair();
    const sender = createPhotoAssetTransfer(
      senderConnection,
      authorizedSession(),
    );
    const receiver = createPhotoAssetTransfer(
      receiverConnection,
      authorizedSession(),
    );
    const receivedAsset = new Promise<
      Awaited<ReturnType<typeof validateReceivedAssets>>[number]
    >((resolve) => {
      receiver.onAsset(resolve);
    });
    const receipt = await sender.send(jpeg());
    const asset = await receivedAsset;
    expect(asset.assetId).toBe(receipt.transferId);
    expect(asset.sha256).toBe(receipt.sha256);

    const factory = new FakeIndexedDB();
    const store = createFrameStore({
      indexedDBFactory: factory as unknown as IDBFactory,
      databaseName: "transfer-commit",
    });
    const committed = await store.commit(
      {
        revision: 1,
        items: [{ id: "photo-1", kind: "asset", assetId: asset.assetId }],
      },
      [asset],
    );
    expect(committed).toMatchObject({
      revision: 1,
      items: [{ kind: "asset", assetId: asset.assetId }],
    });
    expect(factory.database.stores.get("assets")?.has(asset.assetId)).toBe(
      true,
    );
    expect(await store.readCommitted()).toEqual(committed);
    sender.close();
    receiver.close();
    await senderConnection.disconnect();
    await store.close();
  });

  it("stores URL entries as references and preserves the prior revision after quota failure", async () => {
    const factory = new FakeIndexedDB();
    const store = createFrameStore({
      indexedDBFactory: factory as unknown as IDBFactory,
      databaseName: "quota-rollback",
    });
    const prior = await store.commit({
      revision: 1,
      items: [
        { id: "remote", kind: "url", url: "https://example.test/photo.jpg" },
      ],
    });
    expect(factory.database.stores.get("assets")?.size).toBe(0);

    await expect(
      store.commit(
        {
          revision: 2,
          items: [{ id: "bad", kind: "asset", assetId: "bad-1" }],
        },
        [{ assetId: "bad-1", bytes: jpeg(), sha256: "0".repeat(64) }],
      ),
    ).rejects.toMatchObject({ code: "integrity-mismatch" });
    expect(await store.readCommitted()).toEqual(prior);
    expect(factory.database.stores.get("assets")?.size).toBe(0);

    const bytes = jpeg();
    const asset = (
      await validateReceivedAssets([{ assetId: "local-1", bytes }])
    )[0];
    if (!asset) throw new Error("Expected validated asset");
    factory.database.failNextPlaylistPut = true;
    await expect(
      store.commit(
        {
          revision: 2,
          items: [{ id: "local", kind: "asset", assetId: asset.assetId }],
        },
        [asset],
      ),
    ).rejects.toMatchObject({ code: "storage-failed" });
    expect(await store.readCommitted()).toEqual(prior);
    expect(factory.database.stores.get("assets")?.size).toBe(0);
    await store.close();
  });

  it("rejects an aggregate above 64 MiB without changing the stored revision", async () => {
    expect(MAX_STORED_PHOTO_BYTES).toBe(4 * MAX_PHOTO_BYTES);
    const factory = new FakeIndexedDB();
    const store = createFrameStore({
      indexedDBFactory: factory as unknown as IDBFactory,
      databaseName: "aggregate-limit",
    });
    const prior = await store.commit({ revision: 1, items: [] });
    const assets = await validateReceivedAssets(
      Array.from({ length: 5 }, (_, index) => ({
        assetId: `large-${index}`,
        bytes: jpeg(index === 4 ? 3 : MAX_PHOTO_BYTES),
      })),
    );
    const items = assets.map(({ assetId }, index) => ({
      id: `item-${index}`,
      kind: "asset",
      assetId,
    }));
    await expect(
      store.commit({ revision: 2, items }, assets),
    ).rejects.toMatchObject({ code: "aggregate-limit" });
    expect(await store.readCommitted()).toEqual(prior);
    expect(factory.database.stores.get("assets")?.size).toBe(0);
    await store.close();
  });
});
