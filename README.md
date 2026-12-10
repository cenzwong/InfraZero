# InfraZero.js

**Your browser is the infrastructure.**

A browser-first JavaScript library for building applications without dedicated backend infrastructure.

InfraZero is the broader project vision; InfraZero.js is its JavaScript implementation.

## What is implemented

The current TypeScript API provides browser ESM primitives for in-process and WebRTC data-channel transports, peer identity and pairing, capability-checked RPC, authenticated events, connection lifecycle management, and bounded binary transfer. RPC handlers run in the connected browser context. Applications own their UI, application data, persistence, and signaling policy; the library has no mandatory backend or signaling service. This supports client-owned, local-first application designs without making InfraZero.js a local database.

The examples are static HTML and JavaScript and can be served from a repository subpath. Direct WebRTC reachability depends on the application’s signaling and network configuration; the included manual-SDP examples do not promise Internet or cross-network connectivity.

## Package and API

The single planned npm package is `infrazero`. It is still private and has not been published. After a separately authorized release, installation will be:

```sh
npm install infrazero
```

The existing public API uses composable functions and TypeScript types; it does not expose an `InfraZero` class. For example:

```ts
import {
  createPairingInvitation,
  createPeerIdentity,
  createRpcPeer,
} from "infrazero";
```

Future `@infrazero/*` packages are only expansion directions. No monorepo or additional package is part of the current implementation.

## Static hosting

The root [static landing page](index.html), demo pages, and their module paths use relative URLs, so they resolve beneath the planned GitHub Pages path `/infrazero.js/` without a domain-root base path. The intended site URL is `https://cenzwong.github.io/infrazero.js/`; GitHub Pages is not currently configured or deployed. No deployment workflow is enabled.

This repository contains the authoritative [Engineering Handoff v2](handoff.md), the source-backed programme and the browser-safe root library. The package provides bounded in-process and direct WebRTC transports, a draft protocol codec, browser identity/pairing, authenticated bounded RPC, best-effort authenticated events, connection lifecycle management, and bounded SHA-256-verified binary transfer.

- [Programme and milestone gates](docs/planning/PROGRAMME.md)
- [Engineering board](board/README.md)
- [Architecture](docs/architecture/README.md)
- [Proposed portable Linux runtime](docs/specs/portable-linux-runtime.md)
- [Authenticated Remote Calculator](examples/remote-calculator/README.md)
- [Remote Frame command slice](examples/remote-frame/README.md)
- [Extraction inventory](docs/EXTRACTION.md)
- [Reference inspection and limitations](docs/research/REFERENCES.md)
- [Changelog](CHANGELOG.md)
- [Browser compatibility matrix](docs/BROWSER-MATRIX.md)
- [Release checklist](docs/RELEASE-CHECKLIST.md)
- [Decision records](docs/decisions/README.md)
- Optional module research: [Yjs](docs/research/YJS-STATE.md), [browser persistence](docs/research/BROWSER-PERSISTENCE.md), [compute](docs/research/REGISTERED-COMPUTE.md), [Bare](docs/research/PEAR-BARE.md), and [Holepunch components](docs/research/HOLEPUNCH-COMPONENTS.md)

## Development

Use [mise](https://mise.jdx.dev/) to install and select the pinned Node.js `26.13.1` and pnpm `12.23.0` versions from `.mise.toml`. CI uses the official [`jdx/mise-action`](https://github.com/jdx/mise-action) action with the same project config.

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm check
```

The first package is the repository root. Its explicit ESM and TypeScript entry points are built from `src/index.ts`. Separate packages will be considered only when dependency, API, lifecycle or distribution needs establish a boundary.

## Runtime

The root package targets browser ESM consumers. Browser use needs Web Crypto, WebRTC data channels, `TextEncoder`, and a secure context such as HTTPS or localhost. A clean consumer installed the local packed artifact and ran the authenticated Remote Calculator in two Chrome Canary `160.0.8189.0` contexts on one host using manual SDP and no ICE servers. This is a package smoke result, not a browser support matrix or a cross-network claim; no minimum browser version is advertised. The Node.js version in `.mise.toml` selects the development toolchain and does not imply Node.js headless support. Node.js headless, Bare Runtime and Holepunch remain outside the browser MVP.

The optional [signaled WebRTC boundary](docs/architecture/TRANSPORT.md#connection-establishment-and-recovery) accepts application-owned signaling and provides a separate owned connection for InfraZero pairing. A PeerJS raw-connection adapter is available without making PeerJS a dependency; its packed local browser checks do not establish cross-network support or release approval.

<img width="795" height="586" alt="image" src="https://github.com/user-attachments/assets/86cf6421-91da-4b1d-9265-1389f3fbca9f" />

<img width="788" height="631" alt="image" src="https://github.com/user-attachments/assets/4d96f9e6-1328-4631-b8fe-8ec841b63a9c" />
<img width="789" height="724" alt="image" src="https://github.com/user-attachments/assets/7a9a2aef-bf2e-4cb9-a4ec-f20146648514" />
<img width="776" height="616" alt="image" src="https://github.com/user-attachments/assets/d750dac9-ad26-4f41-a68a-7a916932f483" />
<img width="783" height="759" alt="image" src="https://github.com/user-attachments/assets/0d838936-7219-4548-9ee5-01922fee8fd6" />
<img width="777" height="611" alt="image" src="https://github.com/user-attachments/assets/4128f7dd-b20e-4aec-9db8-9ffbfde54fce" />
