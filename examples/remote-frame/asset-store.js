import { createBinaryTransferPeer } from "../../dist/index.js";

export const MAX_PHOTO_BYTES = 16 * 1024 * 1024;
export const MAX_STORED_PHOTO_BYTES = 64 * 1024 * 1024;
export const PHOTO_ASSET_CAPABILITY = "frame.asset.transfer";

export class PhotoAssetError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PhotoAssetError";
    this.code = code;
  }
}

export function createFrameStore({
  indexedDBFactory = globalThis.indexedDB,
  databaseName = "infrazero-remote-frame",
} = {}) {
  if (!indexedDBFactory) {
    throw new PhotoAssetError(
      "storage-unavailable",
      "IndexedDB is not available.",
    );
  }
  const database = openDatabase(indexedDBFactory, databaseName);

  return {
    async readCommitted() {
      const db = await database;
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(["playlist"], "readonly");
        const request = transaction.objectStore("playlist").get("committed");
        request.onsuccess = () => resolve(request.result?.state ?? null);
        request.onerror = () => reject(request.error ?? storageError());
      });
    },
    async readAsset(assetId) {
      const db = await database;
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(["assets"], "readonly");
        const request = transaction.objectStore("assets").get(assetId);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => reject(request.error ?? storageError());
      });
    },
    async commit(state, receivedAssets = [], { signal } = {}) {
      const db = await database;
      const incoming = await validateReceivedAssets(receivedAssets);
      if (signal?.aborted) {
        throw new PhotoAssetError(
          "stale-session",
          "Session was replaced before the commit started.",
        );
      }
      const incomingById = new Map(
        incoming.map((asset) => [asset.assetId, asset]),
      );
      const referencedIds = [
        ...new Set(
          state.items
            .filter((item) => item.kind === "asset")
            .map((item) => item.assetId),
        ),
      ];
      const referencedSet = new Set(referencedIds);

      return new Promise((resolve, reject) => {
        const transaction = db.transaction(["assets", "playlist"], "readwrite");
        const assetsStore = transaction.objectStore("assets");
        const playlistStore = transaction.objectStore("playlist");
        let failure;
        let previous;
        let committedState;
        const existingAssets = new Map();
        let pendingReads = 1;
        let settled = false;

        const abort = (error) => {
          if (failure) return;
          failure = error;
          try {
            transaction.abort();
          } catch {
            rejectOnce(error);
          }
        };
        const rejectOnce = (error) => {
          if (settled) return;
          settled = true;
          reject(error);
        };
        const maybeCommit = () => {
          pendingReads -= 1;
          if (pendingReads !== 0 || failure) return;
          try {
            if (previous && state.revision < previous.state.revision) {
              throw new PhotoAssetError(
                "stale-revision",
                "Cannot replace a newer stored playlist revision.",
              );
            }
            if (previous && state.revision === previous.state.revision) {
              const sameItems =
                JSON.stringify(state.items) ===
                JSON.stringify(previous.state.items);
              if (!sameItems) {
                throw new PhotoAssetError(
                  "revision-conflict",
                  "Stored playlist revision has different items.",
                );
              }
              committedState = previous.state;
              return;
            }
            for (const assetId of referencedIds) {
              if (!incomingById.has(assetId) && !existingAssets.has(assetId)) {
                throw new PhotoAssetError(
                  "missing-asset",
                  `Playlist asset ${assetId} is not available.`,
                );
              }
            }
            const aggregateBytes = referencedIds.reduce((total, assetId) => {
              const asset =
                incomingById.get(assetId) ?? existingAssets.get(assetId);
              return total + asset.size;
            }, 0);
            if (aggregateBytes > MAX_STORED_PHOTO_BYTES) {
              throw new PhotoAssetError(
                "aggregate-limit",
                "Committed images exceed 64 MiB.",
              );
            }
            committedState = {
              revision: state.revision,
              items: state.items.map((item) => ({ ...item })),
              recentOperations: (state.recentOperations ?? []).map(
                (operation) => ({ ...operation }),
              ),
            };
            playlistStore.put({ key: "committed", state: committedState });
            for (const asset of incoming) assetsStore.put(asset);
            if (previous) {
              const previousAssetIds = previous.state.items
                .filter((item) => item.kind === "asset")
                .map((item) => item.assetId);
              for (const assetId of new Set(previousAssetIds)) {
                if (!referencedSet.has(assetId)) assetsStore.delete(assetId);
              }
            }
          } catch (error) {
            abort(error);
          }
        };

        const previousRequest = playlistStore.get("committed");
        previousRequest.onsuccess = () => {
          previous = previousRequest.result ?? null;
          if (previous?.state) {
            const previousIds = previous.state.items
              .filter((item) => item.kind === "asset")
              .map((item) => item.assetId);
            for (const assetId of new Set(previousIds)) {
              if (incomingById.has(assetId)) continue;
              pendingReads += 1;
              const request = assetsStore.get(assetId);
              request.onsuccess = () => {
                if (request.result) existingAssets.set(assetId, request.result);
                maybeCommit();
              };
              request.onerror = () => abort(request.error ?? storageError());
            }
          }
          maybeCommit();
        };
        previousRequest.onerror = () =>
          abort(previousRequest.error ?? storageError());
        const onSignalAbort = () =>
          abort(
            new PhotoAssetError(
              "stale-session",
              "Session was replaced before the commit completed.",
            ),
          );
        signal?.addEventListener("abort", onSignalAbort, { once: true });
        transaction.oncomplete = () => {
          signal?.removeEventListener("abort", onSignalAbort);
          if (settled) return;
          settled = true;
          resolve(committedState);
        };
        transaction.onabort = () => {
          signal?.removeEventListener("abort", onSignalAbort);
          rejectOnce(
            failure instanceof PhotoAssetError ? failure : storageError(),
          );
        };
        transaction.onerror = () => {
          if (failure) return;
          abort(storageError());
        };
        if (signal?.aborted) onSignalAbort();
      });
    },
    async close() {
      const db = await database;
      db.close();
    },
  };
}

export function createPhotoAssetTransfer(connection, session, options = {}) {
  session.assertAuthorized(PHOTO_ASSET_CAPABILITY);
  const transfer = createBinaryTransferPeer(connection, {
    maxTransferBytes: MAX_PHOTO_BYTES,
    ...options,
  });
  const assetHandlers = new Set();
  const errorHandlers = new Set();
  const removeTransfer = transfer.onTransfer((received) => {
    try {
      session.assertAuthorized(PHOTO_ASSET_CAPABILITY);
      const mediaType = detectImageType(received.bytes);
      const asset = {
        assetId: received.transferId,
        bytes: received.bytes,
        mediaType,
        size: received.size,
        sha256: received.sha256,
      };
      for (const handler of [...assetHandlers]) handler(asset);
    } catch (error) {
      reportError(error);
    }
  });
  const removeError = transfer.onError(reportError);

  function reportError(error) {
    const photoError =
      error instanceof PhotoAssetError
        ? error
        : new PhotoAssetError(
            "invalid-asset",
            error instanceof Error ? error.message : "Photo asset rejected.",
          );
    for (const handler of [...errorHandlers]) {
      try {
        handler(photoError);
      } catch {
        /* observers cannot break transfer cleanup */
      }
    }
  }

  return {
    async send(bytes, options) {
      session.assertAuthorized(PHOTO_ASSET_CAPABILITY);
      validateImageBytes(bytes);
      return transfer.send(bytes, options);
    },
    onAsset(handler) {
      assetHandlers.add(handler);
      return () => assetHandlers.delete(handler);
    },
    onError(handler) {
      errorHandlers.add(handler);
      return () => errorHandlers.delete(handler);
    },
    close() {
      removeTransfer();
      removeError();
      assetHandlers.clear();
      errorHandlers.clear();
      transfer.close();
    },
  };
}

export function validateImageBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new PhotoAssetError(
      "invalid-image",
      "Image bytes are empty or malformed.",
    );
  }
  if (bytes.byteLength > MAX_PHOTO_BYTES) {
    throw new PhotoAssetError("item-limit", "Image exceeds 16 MiB.");
  }
  return detectImageType(bytes);
}

export async function validateReceivedAssets(receivedAssets) {
  if (!Array.isArray(receivedAssets)) {
    throw new PhotoAssetError(
      "invalid-asset",
      "Received assets must be an array.",
    );
  }
  const validated = [];
  const seen = new Set();
  for (const received of receivedAssets) {
    if (
      !received ||
      typeof received.assetId !== "string" ||
      received.assetId.length === 0 ||
      received.assetId.length > 128
    ) {
      throw new PhotoAssetError("invalid-asset", "Asset ID is malformed.");
    }
    if (seen.has(received.assetId))
      throw new PhotoAssetError(
        "duplicate-asset",
        "Asset batch contains a duplicate ID.",
      );
    seen.add(received.assetId);
    const mediaType = validateImageBytes(received.bytes);
    if (received.mediaType && received.mediaType !== mediaType) {
      throw new PhotoAssetError(
        "invalid-image",
        "Declared media type does not match image bytes.",
      );
    }
    const size = received.bytes.byteLength;
    if (received.size !== undefined && received.size !== size) {
      throw new PhotoAssetError(
        "invalid-asset",
        "Declared image size does not match received bytes.",
      );
    }
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      received.bytes,
    );
    const sha256 = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    if (received.sha256 && received.sha256.toLowerCase() !== sha256) {
      throw new PhotoAssetError(
        "integrity-mismatch",
        "Image digest does not match transfer metadata.",
      );
    }
    validated.push({
      assetId: received.assetId,
      bytes: received.bytes.slice(),
      mediaType,
      size,
      sha256,
    });
  }
  return validated;
}

function detectImageType(bytes) {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    ascii(bytes.subarray(0, 4)) === "RIFF" &&
    ascii(bytes.subarray(8, 12)) === "WEBP"
  )
    return "image/webp";
  if (
    bytes.length >= 6 &&
    ["GIF87a", "GIF89a"].includes(ascii(bytes.subarray(0, 6)))
  )
    return "image/gif";
  throw new PhotoAssetError(
    "unsupported-type",
    "Only JPEG, PNG, WebP and GIF image data is supported.",
  );
}

function ascii(bytes) {
  return String.fromCharCode(...bytes);
}

function openDatabase(indexedDBFactory, name) {
  return new Promise((resolve, reject) => {
    const request = indexedDBFactory.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("assets"))
        db.createObjectStore("assets", { keyPath: "assetId" });
      if (!db.objectStoreNames.contains("playlist"))
        db.createObjectStore("playlist", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? storageError());
  });
}

function storageError() {
  return new PhotoAssetError(
    "storage-failed",
    "Browser storage transaction failed.",
  );
}
