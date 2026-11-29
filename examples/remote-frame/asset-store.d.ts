import type {
  BinaryTransferPeerOptions,
  TransportConnection,
} from "../../src/index.js";

export const MAX_PHOTO_BYTES: 16777216;
export const MAX_STORED_PHOTO_BYTES: 67108864;
export const PHOTO_ASSET_CAPABILITY: "frame.asset.transfer";

export class PhotoAssetError extends Error {
  readonly code: string;
}

export interface PhotoAsset {
  readonly assetId: string;
  readonly bytes: Uint8Array;
  readonly mediaType: string;
  readonly size: number;
  readonly sha256: string;
}

export interface ReceivedPhotoAsset {
  readonly assetId: string;
  readonly bytes: Uint8Array;
  readonly mediaType?: string;
  readonly size?: number;
  readonly sha256?: string;
}

export interface FrameStore {
  readCommitted(): Promise<{
    revision: number;
    items: readonly Record<string, unknown>[];
    recentOperations?: readonly { id: string; fingerprint: string }[];
  } | null>;
  readAsset(assetId: string): Promise<PhotoAsset | null>;
  commit(
    state: {
      revision: number;
      items: readonly Record<string, unknown>[];
      recentOperations?: readonly { id: string; fingerprint: string }[];
    },
    receivedAssets?: readonly ReceivedPhotoAsset[],
    options?: { signal?: AbortSignal },
  ): Promise<{ revision: number; items: Record<string, unknown>[] }>;
  close(): Promise<void>;
}

export function createFrameStore(options?: {
  indexedDBFactory?: IDBFactory;
  databaseName?: string;
}): FrameStore;

export function createPhotoAssetTransfer(
  connection: TransportConnection,
  session: { assertAuthorized(capability: string): void },
  options?: BinaryTransferPeerOptions,
): {
  send(
    bytes: Uint8Array,
    options?: { signal?: AbortSignal },
  ): Promise<{ transferId: string; size: number; sha256: string }>;
  onAsset(handler: (asset: PhotoAsset) => void): () => void;
  onError(handler: (error: PhotoAssetError) => void): () => void;
  close(): void;
};

export function validateImageBytes(bytes: Uint8Array): string;
export function validateReceivedAssets(
  receivedAssets: readonly ReceivedPhotoAsset[],
): Promise<PhotoAsset[]>;
