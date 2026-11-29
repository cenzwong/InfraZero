# InfraZero
Your browser is the infrastructure.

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
