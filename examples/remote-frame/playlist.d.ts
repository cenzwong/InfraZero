export declare const MAX_PLAYLIST_ITEMS: 128;
export declare const MAX_URL_REFERENCE_BYTES: 4096;
export declare const MAX_RECENT_OPERATION_IDS: 256;

export type PlaylistItem =
  | { readonly id: string; readonly kind: "url"; readonly url: string }
  | { readonly id: string; readonly kind: "asset"; readonly assetId: string };

export interface PlaylistState {
  readonly revision: number;
  readonly items: readonly PlaylistItem[];
  readonly recentOperations: readonly {
    readonly id: string;
    readonly fingerprint: string;
  }[];
}

export type PlaylistOperation =
  | {
      readonly kind: "add";
      readonly item: PlaylistItem;
      readonly index?: number;
    }
  | { readonly kind: "remove"; readonly itemId: string }
  | { readonly kind: "reorder"; readonly itemIds: readonly string[] };

export interface PlaylistSnapshot {
  readonly type: "snapshot";
  readonly revision: number;
  readonly items: readonly PlaylistItem[];
}

export interface PlaylistDelta {
  readonly type: "delta";
  readonly operationId: string;
  readonly baseRevision: number;
  readonly revision: number;
  readonly operation: PlaylistOperation;
}

export type PlaylistErrorCode =
  | "stale-revision"
  | "missing-base"
  | "revision-conflict"
  | "replay-conflict"
  | "duplicate-item"
  | "item-not-found"
  | "item-limit"
  | "url-limit"
  | "invalid-operation";

export declare class PlaylistError extends Error {
  readonly code: PlaylistErrorCode;
}

export declare function createEmptyPlaylist(): PlaylistState;
export declare function applyPlaylistSnapshot(
  current: PlaylistState,
  snapshot: PlaylistSnapshot,
): PlaylistState;
export declare function applyPlaylistDelta(
  current: PlaylistState,
  delta: PlaylistDelta,
): PlaylistState;
