import { describe, expect, it } from "vitest";
import {
  MAX_PLAYLIST_ITEMS,
  MAX_URL_REFERENCE_BYTES,
  PlaylistError,
  applyPlaylistDelta,
  applyPlaylistSnapshot,
  createEmptyPlaylist,
  type PlaylistDelta,
  type PlaylistItem,
} from "../examples/remote-frame/playlist.js";

function urlItem(
  id: string,
  url = `https://images.example/${id}.jpg`,
): PlaylistItem {
  return { id, kind: "url", url };
}

function delta(
  operationId: string,
  baseRevision: number,
  operation: PlaylistDelta["operation"],
): PlaylistDelta {
  return {
    type: "delta",
    operationId,
    baseRevision,
    revision: baseRevision + 1,
    operation,
  };
}

describe("Remote Frame playlist model", () => {
  it("converges independent models through snapshot, add, reorder and remove", () => {
    const snapshot = {
      type: "snapshot" as const,
      revision: 1,
      items: [urlItem("one")],
    };
    let admin = applyPlaylistSnapshot(createEmptyPlaylist(), snapshot);
    let frame = applyPlaylistSnapshot(createEmptyPlaylist(), snapshot);
    const add = delta("op-add", 1, {
      kind: "add",
      item: { id: "two", kind: "asset", assetId: "asset-two" },
    });
    admin = applyPlaylistDelta(admin, add);
    frame = applyPlaylistDelta(frame, add);
    const reorder = delta("op-reorder", 2, {
      kind: "reorder",
      itemIds: ["two", "one"],
    });
    admin = applyPlaylistDelta(admin, reorder);
    frame = applyPlaylistDelta(frame, reorder);
    const remove = delta("op-remove", 3, { kind: "remove", itemId: "two" });
    admin = applyPlaylistDelta(admin, remove);
    frame = applyPlaylistDelta(frame, remove);

    expect(frame).toEqual(admin);
    expect(frame).toMatchObject({
      revision: 4,
      items: [{ id: "one", kind: "url" }],
    });
  });

  it("makes identical duplicate operations idempotent and rejects operation ID reuse", () => {
    const initial = applyPlaylistSnapshot(createEmptyPlaylist(), {
      type: "snapshot",
      revision: 1,
      items: [urlItem("one")],
    });
    const add = delta("op-same", 1, { kind: "add", item: urlItem("two") });
    const committed = applyPlaylistDelta(initial, add);

    expect(applyPlaylistDelta(committed, add)).toBe(committed);
    expect(committed.items.map(({ id }) => id)).toEqual(["one", "two"]);
    expect(() =>
      applyPlaylistDelta(
        committed,
        delta("op-same", 2, { kind: "remove", itemId: "two" }),
      ),
    ).toThrowError(PlaylistError);
    expect(() =>
      applyPlaylistDelta(
        committed,
        delta("op-same", 2, { kind: "remove", itemId: "two" }),
      ),
    ).toThrowError(/reused with different content/);
  });

  it("preserves committed state on stale, missing-base and invalid operations", () => {
    const current = applyPlaylistSnapshot(createEmptyPlaylist(), {
      type: "snapshot",
      revision: 3,
      items: [urlItem("one"), urlItem("two")],
    });
    const before = structuredClone(current);
    expect(() =>
      applyPlaylistDelta(current, {
        ...delta("future", 5, { kind: "remove", itemId: "one" }),
        revision: 6,
      }),
    ).toThrowError(/base revision is not available/);
    expect(() =>
      applyPlaylistDelta(
        current,
        delta("stale", 2, { kind: "remove", itemId: "one" }),
      ),
    ).toThrowError(/older than the committed revision/);
    expect(() =>
      applyPlaylistDelta(
        current,
        delta("bad-reorder", 3, { kind: "reorder", itemIds: ["one", "one"] }),
      ),
    ).toThrowError(/permutation/);
    expect(current).toEqual(before);
    expect(current.revision).toBe(3);
  });

  it("enforces 128 items before mutation and accepts a snapshot at the limit", () => {
    const items = Array.from({ length: MAX_PLAYLIST_ITEMS }, (_, index) =>
      urlItem(`item-${index}`),
    );
    const current = applyPlaylistSnapshot(createEmptyPlaylist(), {
      type: "snapshot",
      revision: 1,
      items,
    });
    expect(current.items).toHaveLength(128);
    expect(() =>
      applyPlaylistDelta(
        current,
        delta("overflow", 1, { kind: "add", item: urlItem("overflow") }),
      ),
    ).toThrowError(/item limit/);
    expect(() =>
      applyPlaylistSnapshot(createEmptyPlaylist(), {
        type: "snapshot",
        revision: 1,
        items: [...items, urlItem("overflow")],
      }),
    ).toThrowError(/item limit/);
    expect(current.items).toHaveLength(128);
    expect(current.revision).toBe(1);
  });

  it("enforces URL scheme, credential, fragment and UTF-8 length limits", () => {
    const prefix = "https://images.example/";
    const exact = `${prefix}${"a".repeat(MAX_URL_REFERENCE_BYTES - prefix.length)}`;
    const accepted = applyPlaylistSnapshot(createEmptyPlaylist(), {
      type: "snapshot",
      revision: 1,
      items: [urlItem("exact", exact)],
    });
    expect(accepted.items[0]).toMatchObject({ url: exact });

    for (const url of [
      "http://images.example/picture.jpg",
      "https://user:secret@images.example/picture.jpg",
      "https://images.example/picture.jpg#fragment",
      `${prefix}${"a".repeat(MAX_URL_REFERENCE_BYTES - prefix.length + 1)}`,
    ]) {
      expect(() =>
        applyPlaylistSnapshot(createEmptyPlaylist(), {
          type: "snapshot",
          revision: 1,
          items: [urlItem("invalid", url)],
        }),
      ).toThrow(PlaylistError);
    }
  });

  it("rejects conflicting snapshots, duplicate IDs and invalid asset references", () => {
    const current = applyPlaylistSnapshot(createEmptyPlaylist(), {
      type: "snapshot",
      revision: 2,
      items: [urlItem("one")],
    });
    expect(
      applyPlaylistSnapshot(current, {
        type: "snapshot",
        revision: 2,
        items: [urlItem("one")],
      }),
    ).toBe(current);
    expect(() =>
      applyPlaylistSnapshot(current, {
        type: "snapshot",
        revision: 2,
        items: [urlItem("different")],
      }),
    ).toThrowError(/different items/);
    expect(() =>
      applyPlaylistSnapshot(createEmptyPlaylist(), {
        type: "snapshot",
        revision: 1,
        items: [urlItem("one"), urlItem("one")],
      }),
    ).toThrowError(/duplicate item IDs/);
    expect(() =>
      applyPlaylistSnapshot(createEmptyPlaylist(), {
        type: "snapshot",
        revision: 1,
        items: [{ id: "empty-asset", kind: "asset", assetId: "" }],
      }),
    ).toThrowError(/source is unsupported/);
  });
});
