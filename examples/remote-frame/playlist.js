export const MAX_PLAYLIST_ITEMS = 128;
export const MAX_URL_REFERENCE_BYTES = 4 * 1024;
export const MAX_RECENT_OPERATION_IDS = 256;

export class PlaylistError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PlaylistError";
    this.code = code;
  }
}

export function createEmptyPlaylist() {
  return freezeState({ revision: 0, items: [], recentOperations: [] });
}

export function applyPlaylistSnapshot(current, snapshot) {
  validateState(current);
  if (!snapshot || typeof snapshot !== "object" || snapshot.type !== "snapshot")
    invalid("Expected a playlist snapshot.");
  assertKeys(snapshot, ["type", "revision", "items"]);
  validateRevision(snapshot.revision);
  const items = validateItems(snapshot.items);

  if (snapshot.revision < current.revision) {
    throw new PlaylistError(
      "stale-revision",
      "Snapshot revision is older than the committed revision.",
    );
  }
  if (snapshot.revision === current.revision) {
    if (sameItems(current.items, items)) return current;
    throw new PlaylistError(
      "revision-conflict",
      "Snapshot reuses a committed revision with different items.",
    );
  }

  return freezeState({
    revision: snapshot.revision,
    items,
    recentOperations: current.recentOperations,
  });
}

export function applyPlaylistDelta(current, delta) {
  validateState(current);
  if (!delta || typeof delta !== "object" || delta.type !== "delta")
    invalid("Expected a playlist delta.");
  assertKeys(delta, [
    "type",
    "operationId",
    "baseRevision",
    "revision",
    "operation",
  ]);
  validateOperationId(delta.operationId);
  validateRevision(delta.baseRevision);
  validateRevision(delta.revision);

  const fingerprint = JSON.stringify({
    baseRevision: delta.baseRevision,
    revision: delta.revision,
    operation: delta.operation,
  });
  const priorOperation = current.recentOperations.find(
    ({ id }) => id === delta.operationId,
  );
  if (priorOperation) {
    if (priorOperation.fingerprint === fingerprint) return current;
    throw new PlaylistError(
      "replay-conflict",
      "Operation ID was reused with different content.",
    );
  }
  if (
    delta.baseRevision < current.revision ||
    delta.revision <= current.revision
  ) {
    throw new PlaylistError(
      "stale-revision",
      "Delta revision is older than the committed revision.",
    );
  }
  if (delta.baseRevision > current.revision) {
    throw new PlaylistError(
      "missing-base",
      "Delta base revision is not available.",
    );
  }
  if (delta.revision !== delta.baseRevision + 1) {
    invalid("Delta revision must increment its base by exactly one.");
  }

  const items = applyOperation(current.items, delta.operation);
  const recentOperations = [
    ...current.recentOperations,
    { id: delta.operationId, fingerprint },
  ].slice(-MAX_RECENT_OPERATION_IDS);
  return freezeState({
    revision: delta.revision,
    items,
    recentOperations,
  });
}

function applyOperation(currentItems, operation) {
  if (!operation || typeof operation !== "object")
    invalid("Delta operation is malformed.");
  if (operation.kind === "add") {
    assertKeys(operation, ["kind", "item"], ["index"]);
    const item = validateItem(operation.item);
    if (currentItems.some(({ id }) => id === item.id)) {
      throw new PlaylistError(
        "duplicate-item",
        "Item ID already exists in the playlist.",
      );
    }
    if (currentItems.length >= MAX_PLAYLIST_ITEMS) {
      throw new PlaylistError(
        "item-limit",
        "Playlist item limit would be exceeded.",
      );
    }
    const index = operation.index ?? currentItems.length;
    if (
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index > currentItems.length
    ) {
      invalid("Add index must refer to an insertion point in the playlist.");
    }
    const items = [...currentItems];
    items.splice(index, 0, item);
    return items;
  }
  if (operation.kind === "remove") {
    assertKeys(operation, ["kind", "itemId"]);
    const index = currentItems.findIndex(({ id }) => id === operation.itemId);
    if (index < 0)
      throw new PlaylistError(
        "item-not-found",
        "Cannot remove a missing playlist item.",
      );
    return currentItems.filter(({ id }) => id !== operation.itemId);
  }
  if (operation.kind === "reorder") {
    assertKeys(operation, ["kind", "itemIds"]);
    if (
      !Array.isArray(operation.itemIds) ||
      operation.itemIds.length !== currentItems.length
    ) {
      invalid("Reorder must list every current item exactly once.");
    }
    const byId = new Map(currentItems.map((item) => [item.id, item]));
    const items = operation.itemIds.map((id) => byId.get(id));
    if (
      items.some((item) => item === undefined) ||
      new Set(operation.itemIds).size !== currentItems.length
    ) {
      invalid("Reorder IDs must be a permutation of the current playlist.");
    }
    return items;
  }
  invalid("Unsupported playlist operation.");
}

function validateState(state) {
  if (
    !state ||
    !Number.isSafeInteger(state.revision) ||
    state.revision < 0 ||
    !Array.isArray(state.items) ||
    !Array.isArray(state.recentOperations)
  ) {
    invalid("Committed playlist state is malformed.");
  }
}

function validateItems(items) {
  if (!Array.isArray(items)) invalid("Snapshot items must be an array.");
  if (items.length > MAX_PLAYLIST_ITEMS) {
    throw new PlaylistError(
      "item-limit",
      "Playlist item limit would be exceeded.",
    );
  }
  const validated = items.map(validateItem);
  if (new Set(validated.map(({ id }) => id)).size !== validated.length) {
    throw new PlaylistError(
      "duplicate-item",
      "Snapshot contains duplicate item IDs.",
    );
  }
  return validated;
}

function validateItem(item) {
  if (
    !item ||
    typeof item !== "object" ||
    typeof item.id !== "string" ||
    item.id.length === 0 ||
    item.id.length > 128
  ) {
    invalid("Playlist item must have a stable ID of 1 to 128 characters.");
  }
  if (item.kind === "url") {
    assertKeys(item, ["id", "kind", "url"]);
    validateUrl(item.url);
    return { id: item.id, kind: "url", url: item.url };
  }
  if (
    item.kind === "asset" &&
    typeof item.assetId === "string" &&
    item.assetId.length > 0 &&
    item.assetId.length <= 128
  ) {
    assertKeys(item, ["id", "kind", "assetId"]);
    return { id: item.id, kind: "asset", assetId: item.assetId };
  }
  invalid("Playlist item source is unsupported or malformed.");
}

function validateUrl(value) {
  if (
    typeof value !== "string" ||
    new TextEncoder().encode(value).byteLength > MAX_URL_REFERENCE_BYTES
  ) {
    throw new PlaylistError("url-limit", "URL reference exceeds 4 KiB.");
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    invalid("URL reference must be an absolute HTTPS URL.");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  ) {
    invalid("URL reference must use HTTPS without credentials or a fragment.");
  }
}

function validateOperationId(id) {
  if (typeof id !== "string" || id.length === 0 || id.length > 128) {
    invalid("Operation ID must contain 1 to 128 characters.");
  }
}

function validateRevision(revision) {
  if (!Number.isSafeInteger(revision) || revision < 0) {
    invalid("Playlist revision must be a non-negative safe integer.");
  }
}

function assertKeys(value, requiredKeys, optionalKeys = []) {
  const keys = Object.keys(value);
  if (
    requiredKeys.some((key) => !keys.includes(key)) ||
    keys.some(
      (key) => !requiredKeys.includes(key) && !optionalKeys.includes(key),
    )
  ) {
    invalid("Playlist value contains unknown or missing fields.");
  }
}

function sameItems(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function freezeState(state) {
  const items = state.items.map((item) => Object.freeze({ ...item }));
  return Object.freeze({
    revision: state.revision,
    items: Object.freeze(items),
    recentOperations: Object.freeze(
      state.recentOperations.map((operation) =>
        Object.freeze({ ...operation }),
      ),
    ),
  });
}

function invalid(message) {
  throw new PlaylistError("invalid-operation", message);
}
