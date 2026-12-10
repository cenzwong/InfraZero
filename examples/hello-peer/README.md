# Hello Peer

This static example exchanges bounded text and binary frames using the InfraZero.js direct WebRTC transport. It does not authenticate the peer or include a signaling service; use only non-sensitive sample data.

## Run locally

From the repository root:

```sh
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm build
python3 -m http.server 4173 --bind 127.0.0.1
```

Open these URLs in two independent browser contexts using a supported WebRTC browser:

- Offerer: `http://127.0.0.1:4173/examples/hello-peer/?role=offerer`
- Answerer: `http://127.0.0.1:4173/examples/hello-peer/?role=answerer`

## Manual signaling

1. In the offerer page, select **Prepare offer** and copy its local description JSON.
2. Paste it into the answerer’s remote-description field and select **Apply remote description**.
3. Copy the answerer’s local description JSON back to the offerer and select **Apply remote description** there.
4. Once each page reports `connected`, send the text and binary samples in both directions, then close either peer.

Both pages configure `RTCPeerConnection` with `iceServers: []`. The exchange depends on a direct route that the browser can establish from its local candidates, usually when both contexts run on one host or a suitable local network. The example does not provide STUN/TURN, public signaling, NAT traversal guarantees or internet reachability. Manual SDP copy/paste is unauthenticated and must not carry secrets. The application owns signaling policy for any real deployment.

The same underlying byte contract runs against the deterministic in-process provider in `tests/transport.test.ts`; the full shared transport contract is exercised in `tests/browser/webrtc.html`. Browser version, signaling configuration and observed sample payloads must be recorded with each validation run. This example is not a supported provider/version claim.

## Recorded local validation

On 2026-11-28, the example was built with the repository's configured mise Node.js/pnpm toolchain and served with the commands above. Two independent pages in Google Chrome Canary `159.0.0.0` exchanged the manual SDP offer/answer on one host with `iceServers: []`. Both pages reached `connected`; each received `Hello from this browser` and bytes `[0, 1, 127, 255]`; closing the offerer caused the answerer to report `disconnected`. No signaling service or STUN/TURN server was used. `tests/browser/webrtc.html` reported `PASS` in the same browser build. This is local development evidence only, not a compatibility or Internet-reachability claim.
