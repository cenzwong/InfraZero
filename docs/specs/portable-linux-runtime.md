# Portable Linux execution runtime

Proposed extension to the [engineering handoff](../../handoff.md). See [ADR-014](../decisions/ADR-014-optional-portable-linux-runtime.md) and the [task index](../planning/TASK-INDEX.md). The [Unkernel repository](https://github.com/pithings/unkernel) and [upstream demo](https://unkernel.dev/) are discovery inputs. TASK-055 recorded an experimental SDK and image pin and local guest results; source/licence inventory, standard Pages behavior and the support matrix remain unverified.

## Architecture and scope

An application explicitly imports and creates `@infrazero/runtime-linux`. The optional package owns configuration, diagnostics, lifecycle and static asset resolution. A pinned Unkernel SDK owns kernel execution, emulation, processes, disks, devices and virtual networking. The existing root `infrazero` package stays independent of this dependency and its assets. Reuse a browser-native capability where it meets the workload. Keep application behavior in the examples, preserve PocketDB's browser-native defaults, and leave its migration out of this work.

## Proposed interface

| Surface | Contract to validate against the pinned SDK |
|---|---|
| `LinuxRuntime.checkSupport()` | Report WASM, JSPI or upstream fallback, worker execution, cross-origin isolation, SharedArrayBuffer, persistent storage and CPU limits. Give remediation for unsupported configurations. |
| `LinuxRuntime.create(options)` | Explicit lazy start with progress and readiness. Start evaluation with Alpine, 256 MiB, one CPU, automatic mode and networking/persistence off. Measure before fixing defaults. Also prove the base system without a distribution image. |
| `exec(command, args, options)`, `spawn(command, args, options)` | Use argument arrays. Map stdout, stderr, exit code, environment, working directory, stdin, binary output and streaming to verified upstream features. Distinguish process failure from runtime failure. Document unsupported semantics. |
| `fetch(url, init)` | Use upstream guest HTTP for services inside the VM, with guest internet disabled in the baseline. |
| `writeFile`, `readFile` | Small bounded exchange using upstream filesystem or command facilities. Validate guest paths and keep explicitly mounted files separate from application data. |
| `sync()`, `stop()` | Track initialising, running, stopping, stopped and failure. Make shutdown idempotent, flush and request a clean guest shutdown, then use supported forced termination if necessary. Release resources on failed start and stop. |
| Persistent reset | Opt-in upstream browser disk, keyed by application namespace and runtime identity. Refuse unsafe active-disk reset or accidental concurrent sharing. Surface quota errors and document browser-data clearing. |

## Static distribution and trust

Pin compatible SDK, WASM, worker and image assets. Prepare assets from trusted sources, verify integrity, record byte sizes, and use a configurable URL that resolves under Pages repository subpaths. Test the deployed WASM MIME type and byte-range responses. If ranges fail, evaluate an upstream-supported full-image path and quantify download and memory costs. Standard GitHub Pages must prove single-CPU boot without isolation headers, proxy or dedicated backend. Test worker/multicore separately under an isolated profile before advertising either. Evaluate effects on existing applications and external resources before considering an isolation service worker.

The baseline is for trusted local workloads. Default to explicit, bounded memory and no external guest network, host mounts, credential access, service exposure or peer-issued execution. Treat guest outputs and any peer-provided data as untrusted. Keep diagnostics free of secrets and document same-origin storage limits. Optional outbound networking requires explicit configuration and documented trust and failure behavior. Peer-accessible services require a separate transport design and explicit authorisation.

Record component provenance, applicable notices and licences, corresponding-source arrangements, and distribution package obligations before publishing assets. Upstream identifies distinct MIT and GPL-2.0 material. Verify the obligations for each selected artifact against its pinned source. See [Unkernel source and licences](https://github.com/pithings/unkernel).

## MVP evidence

- Terminal example shows diagnostics and start progress, streams shell output, and supports stop, optional persistence and explicit reset. Use bundled offline commands such as `uname -a` and `cat /etc/os-release`.
- HTTP example starts a bundled lightweight Linux server or reproducibly prepared CPython service and reads its response through the guest interface with guest internet off.
- Real browser tests cover ARM64 commands, missing command and image, unsupported environment, blocked external guest access, guest HTTP, reload persistence, scoped reset, cleanup and repeat boots. Run existing InfraZero regressions and prove a clean core-only consumer neither bundles nor fetches Linux assets.
- Test both examples at standard GitHub Pages project URLs. Record actual response headers, runtime and upstream versions, OS/device and browser, cold/warm boots, transfer bytes, configured guest memory, observable host memory, command/HTTP latency and disk growth. Publish limitations and any unmet requirement with the evidence.
- Publish usage and asset preparation instructions, deployment configuration, compatibility and performance results, and third-party notices. External deployment and publication follow existing authorization rules.

Future work includes WebRTC service transport with authenticated addressing, framing, backpressure and lifecycle, portable service discovery, candidate workloads such as Redis and PostgreSQL, OPFS disks, multiple instances and distributed execution. Keep active block devices out of CRDT replication.

[IZ-HYP-001](../research/IZ-HYP-001-static-linux.md) maps the broader static full-stack hypothesis to the MVP evidence and a follow-on FastAPI and SQLite workload.
