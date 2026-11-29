import type { BinaryTransferPeer } from "../src/index.js";
import type { TransportConnection } from "../src/transport.js";

export function runBinaryTransferContract(
  createPair: () =>
    | Promise<readonly [TransportConnection, TransportConnection]>
    | readonly [TransportConnection, TransportConnection],
  createTransferPeer: (
    connection: TransportConnection,
    options?: { chunkBytes?: number; maxTransferBytes?: number },
  ) => BinaryTransferPeer,
  label: string,
): Promise<{
  label: string;
  bytes: number;
  sha256: string;
  chunkBytes: number;
}>;
