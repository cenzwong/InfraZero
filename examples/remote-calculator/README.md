# Remote Calculator

This static browser example demonstrates invitation-based identity pairing, capability-checked RPC, and a subscribed application event using the InfraZero.js public API. The owner registers `calculator.add`; the guest invokes it and receives both the correlated RPC response and the `calculator.result` event. The invitation grants only `calculator.invoke` and `calculator.events`. A guest can send a well-formed unauthorized request and a malformed frame to observe rejection behavior.

## Run

From the repository root:

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm build
python3 -m http.server 4173 --bind 127.0.0.1
```

Open in two independent browser contexts:

- Owner: `http://127.0.0.1:4173/examples/remote-calculator/?role=owner`
- Guest: `http://127.0.0.1:4173/examples/remote-calculator/?role=guest`

The owner creates an invitation and shares its token with the guest. Then the owner prepares an offer, the guest applies it and returns the answer, and the owner applies that answer. The example uses direct WebRTC with `iceServers: []`; it has no STUN/TURN service, signaling service, public discovery, or Internet reachability guarantee. Manual SDP copy/paste may work on one host or a suitable local network. Invitation tokens are bearer secrets: share them only with the intended peer and do not put them in URLs, logs or static assets.

The owner page measures elapsed time from **Prepare offer** to the first connected data channel and shows whether it met the handoff's 60-second target. This includes manual copy/paste delay. Record the exact browser, network topology and signaling configuration with each run. A successful local run is not a broad browser or cross-network support claim. TASK-009 and TASK-010 defer Trystero and PeerJS; direct WebRTC is the only provider exercised here.

This is a static browser app; it starts no Node service. The small local Python HTTP server above only serves static files. Deterministic event and protocol checks are in `tests/events.test.ts`, `tests/rpc.test.ts`, and `tests/protocol.test.ts`. The browser path requires independent contexts because authentication is bound to the live WebRTC channel; an in-process transport cannot satisfy that pairing boundary.
