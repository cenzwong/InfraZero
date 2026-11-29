# Authenticated application events

`createPeerEventHub()` attaches best-effort application events to browser-pairing sessions. Every registered peer is checked against the exact transport connection that produced its session. This API is not a durable messaging service, an authorization issuer, or a replacement for RPC.

## Sending and receiving

- `sendTo(fingerprint, topic, payload, { capability })` selects one peer by the stable identity fingerprint in its authenticated session. An unknown peer, disconnected peer, or capability denied by the sender's session is an explicit error.
- `broadcast(topic, payload, { capability })` attempts delivery to every peer registered in that hub. A peer whose authenticated session does not authorize the requested capability is returned with `unauthorized`; unavailable recipients are reported per recipient so one failure does not stop the other sends.
- `subscribe(topic, requiredCapability, handler)` registers a local handler. Incoming events are delivered only to subscribers for the exact topic whose session currently authorizes that subscriber's capability. No matching subscriber means no handler call.
- Each receiving connection checks the message byte limit, envelope, duplicate event ID and current capability before dispatch. A malformed or oversized frame closes that peer connection. Handler failures are reported through `onError` and do not reject the sender's already accepted transport send.

The capability supplied when sending is a local preflight and is not proof of remote authorization. The receiver enforces its own authenticated session scope. The API uses a bounded topic and capability name and the common protocol value limits.

## Delivery meaning and cleanup

`accepted-locally` means the local transport accepted the frame. It does not mean the remote handler ran, the application persisted the event, or the recipient acknowledged it. There are no durable queues, replay, retry, ordering across connections, or application commit acknowledgements. Duplicate IDs are remembered in a bounded per-peer window only; this is limited replay suppression, not durable deduplication.

Unsubscribe removes that handler immediately. Removing a peer or closing the hub removes its message and state listeners and resolves pending fan-out waits when the transport disconnects. A hub close does not close caller-owned transports. Applications must use RPC when they need a correlated result, and must define their own persistence and idempotency policy for mutations.

The event envelope is draft protocol v1 (`type: "event"`, `name`, `payload`). See [protocol bounds](../PROTOCOL.md), the [security model](../SECURITY.md), and [TASK-033](../../board/done/TASK-033-implement-authenticated-peer-events.md).
