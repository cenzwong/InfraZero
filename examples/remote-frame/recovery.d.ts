import type { FrameStore, ReceivedPhotoAsset } from "./asset-store.js";
import type {
  PlaylistDelta,
  PlaylistSnapshot,
  PlaylistState,
} from "./playlist.js";

export type FramePlaylistState = PlaylistState;

export interface FrameSessionScope {
  readonly signal: AbortSignal;
  readonly isCurrent: boolean;
  assertCurrent(): void;
  commit(
    state: FramePlaylistState,
    receivedAssets?: readonly ReceivedPhotoAsset[],
  ): Promise<unknown>;
  trackCleanup(cleanup: () => void): () => void;
  trackSubscription(unsubscribe: () => void): () => void;
  trackTimer(
    timerId: ReturnType<typeof setTimeout>,
    clear?: (id: ReturnType<typeof setTimeout>) => void,
  ): () => void;
  trackObjectURL(url: string, revoke?: (url: string) => void): () => void;
  trackBuffer(bytes: Uint8Array): () => void;
  trackPeer(peer: { close(): void }): () => void;
  close(): void;
}

export function createFrameRecovery(store: FrameStore): {
  getState(): FramePlaylistState;
  compareRevision(remoteRevision: number):
    | { status: "current"; localRevision: number }
    | { status: "remote-behind"; localRevision: number; remoteRevision: number }
    | {
        status: "snapshot-required";
        localRevision: number;
        remoteRevision: number;
      };
  load(): Promise<FramePlaylistState>;
  applySnapshot(
    snapshot: PlaylistSnapshot,
    receivedAssets?: readonly ReceivedPhotoAsset[],
    sessionScope?: FrameSessionScope,
  ): Promise<{ status: "unchanged" | "committed"; state: FramePlaylistState }>;
  applyDelta(
    delta: PlaylistDelta,
    receivedAssets?: readonly ReceivedPhotoAsset[],
    sessionScope?: FrameSessionScope,
  ): Promise<
    | { status: "committed" | "duplicate"; state: FramePlaylistState }
    | { status: "snapshot-required"; revision: number }
  >;
};

export function createFrameSessionGate(store: FrameStore): {
  activate(): FrameSessionScope;
  close(): void;
};
