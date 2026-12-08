import type { TransportConnection } from "../src/transport.js";

export type TransportPairFactory = () => Promise<
  readonly [TransportConnection, TransportConnection]
>;

export declare function runTransportContract(
  provider: string,
  createPair: TransportPairFactory,
): Promise<readonly string[]>;
