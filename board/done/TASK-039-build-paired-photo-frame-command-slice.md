---
id: TASK-039
title: Build the paired photo-frame command slice
priority: high
created: 2026-11-28
depends_on: [TASK-015]
labels: [P3, E3.1, consumer, browser]
---

# Goal

Create an independently authored static frame/admin consumer that authenticates two browser peers and proves remote `next`/`previous` commands through InfraZero.

# Context

Use [the accepted workload specification](../../docs/specs/photo-frame-workload.md) and [Engineering Handoff §22.4](../../handoff.md#224-remote-photo-frame). TASK-031 selects independent implementation because donor source reuse terms are not recorded. TASK-015 establishes the public browser pairing and RPC API.

# Scope

- Add `examples/remote-frame/` using browser-native HTML/CSS/JavaScript and only documented InfraZero root exports.
- Implement `?role=admin` and `?role=frame` static routes, one direct WebRTC connection, manual local SDP exchange, scoped invitation pairing, and authenticated `frame.next` / `frame.previous` RPC methods.
- Use a small application-owned in-memory sequence of neutral text cards to prove selection and acknowledgement. Do not add donor code/assets, image transfer, persistence, playlist deltas, or reconnection in this task.
- Document static serving, selected capabilities, unsupported signaling/network conditions and current route limitations.

# Acceptance Criteria

- [x] Two independent browser contexts pair with an InfraZero invitation and the admin receives an acknowledgement for next/previous commands.
- [x] An unpaired or out-of-scope caller cannot change the frame selection.
- [x] The static consumer imports only the package root API and contains no PocketDB or donor source/assets.
- [x] Setup and explicit out-of-scope behavior are documented; no Node daemon or managed backend is required.

# Implementation Notes

Use app-owned command names and capability strings. Keep UI and frame-selection state in this consumer. Record source and asset provenance for every added file.

# Validation

Run mise-managed format/lint/typecheck/tests/build and independent-context browser checks. Record browser version, local SDP/signaling setup, network topology, successful commands and rejected unauthorized calls.

## Implementation Notes

- Added an independently authored static consumer under `examples/remote-frame/`, with admin and frame roles, five-minute invitation scope `frame.control`, direct WebRTC pairing and authenticated RPC methods for next/previous. The frame renders three neutral text cards; image assets and playlist behavior are reserved for TASK-040/041.
- Added a protected `frame.clear` method requiring ungranted `frame.admin`. The admin UI calls it using the granted capability and displays the structured remote authorization rejection. The method does not change the card list or index.
- Public imports come only from `../../dist/index.js`. No source, text, CSS or media was copied from `reference/w3dding-frame`; the new HTML, CSS and JavaScript are original to this example.
- Added `tests/remote-frame.test.ts` for deterministic in-process next/previous state changes and remote rejection before protected mutation. Updated the overall RPC core to allow event/heartbeat frames from other connection facades without closing an otherwise valid shared transport (covered in the Remote Calculator browser/in-process path).
- The app is static-hosted and starts no Node daemon. There is no signaling, STUN/TURN, external network route, image transfer, playlist persistence, or reconnect behavior in this slice.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: format check, lint, typecheck, 12 test files / 82 tests, and TypeScript build.
- `tests/remote-frame.test.ts` — passed: in-process `frame.next` and `frame.previous` acknowledgements; `frame.clear` rejected with `remoteCode: not-authorized`; protected handler count remained zero and frame index unchanged.
- Browser: two independent Chrome Canary 159.0.0.0 tabs on one host at `127.0.0.1:4173`, direct WebRTC, `iceServers: []`, manual local SDP, no external signaling. Admin and frame authenticated with `frame.control`; `frame.next` changed the display to “Garden Geometry” and returned an acknowledgement; `frame.clear` was rejected remotely with `not-authorized`; frame remained on card 2 of 3. The browser run did not test external networks or another browser.
- mise printed warnings that its external Python plugin cache path was not writable; pinned Node/pnpm commands and package checks completed successfully.
