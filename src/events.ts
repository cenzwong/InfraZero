import { isAuthenticatedPeerSessionForConnection } from "./pairing.js";
import { createPeerEventHubCore } from "./events-core.js";
import type { PeerEventHub, PeerEventHubOptions } from "./events-core.js";

export { PeerEventError } from "./events-core.js";
export type {
  PeerEventContext,
  PeerEventDelivery,
  PeerEventErrorCode,
  PeerEventHub,
  PeerEventHubOptions,
} from "./events-core.js";

/** Create direct and best-effort broadcast event APIs for pairing-authenticated peers. */
export function createPeerEventHub(
  options: PeerEventHubOptions = {},
): PeerEventHub {
  return createPeerEventHubCore(options, (connection, session) =>
    isAuthenticatedPeerSessionForConnection(session, connection),
  );
}
