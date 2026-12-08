# IZ-HYP-001 · Running a full Linux environment on static websites

- Project · InfraZero
- Date · 28 November 2026
- Status · Proposed, pending experimental validation
- Technology · Unkernel, WebAssembly, GitHub Pages

## Research question

Can GitHub Pages deliver a self-contained application whose Linux backend, database and command-line utilities execute in the browser on the user's device? Can InfraZero make that execution environment reusable through an optional package?

**H1.** Static hosting can distribute the frontend, kernel, distribution image, backend code, dependencies and configuration. The browser can then run a useful conventional Linux workload locally with zero dedicated runtime servers.

**H0.** Browser feature restrictions, workload incompatibility, resource overhead or storage constraints prevent this model from being practical for the selected workloads and deployment profile.

Unkernel documents a Linux kernel compiled to WASM, emulated ARM64 userspace, Alpine and Debian images, a TypeScript SDK, IndexedDB disks, virtual sockets, guest HTTP and configurable networking. These are upstream claims. InfraZero's combined workload and deployment profile await experimental validation. See [Unkernel source](https://github.com/pithings/unkernel) and the [upstream demo](https://unkernel.dev/).

## Proposed workload

```mermaid
flowchart LR
    P[GitHub Pages] -->|Static assets| F[Browser frontend]
    F -->|Guest HTTP| U[Optional Unkernel runtime]
    U --> A[FastAPI in guest Linux]
    A --> S[SQLite on guest disk]
    S --> I[Opt-in IndexedDB persistence]
```

The first slice proves a static terminal and bundled lightweight HTTP server. The richer experiment uses a prepackaged FastAPI application and SQLite, with frontend GET and POST through the guest HTTP bridge. The deployment model shifts compute and storage to each participating device. It fits local-first tools, interactive documentation and compatible data-processing workloads. Continuous availability, central authority, protected server-side secrets and unrestricted network access remain outside the model.

The runtime boundary follows the [portable Linux specification](../specs/portable-linux-runtime.md) and [proposed ADR-014](../decisions/ADR-014-optional-portable-linux-runtime.md). Browser-native capabilities keep their existing entry points. Worker and multicore profiles are measured separately. Any isolation service worker requires evaluation of its effects on existing applications and external resources. See [Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [COI Service Worker](https://github.com/gzuidhof/coi-serviceworker) and [WebAssembly](https://webassembly.org/).

## Experiments and ownership

| Experiment | Observable evidence | Board scope |
|---|---|---|
| 1 · Static deployment (H1.1, H1.5) | Standard Pages project URL, asset integrity, MIME and Range, single-CPU boot, guest network disabled and zero runtime servers | TASK-055, TASK-057 |
| 2 · Linux application execution (H1.2) | ARM64 commands, stdout/stderr, exit status and file exchange. Probe Python and Node.js from reproducible images | TASK-056, TASK-059 and TASK-061 |
| 3 · Local backend (H1.3, H1.5) | Repeated JSON GET/POST against bundled FastAPI with no external API or package download | TASK-059 proves baseline guest HTTP; TASK-061 proves FastAPI |
| 4 · Persistent database (H1.4) | SQLite create/query/update, reload and browser restart, export and restore | TASK-058 proves disk persistence; TASK-061 proves database behavior |
| 5 · Performance and compatibility | Cold/warm startup, transfers, configured and observed memory, HTTP latency and responsiveness. Record Python and SQLite timings and compare against suitable JavaScript, Pyodide or native Linux baselines. Compare single CPU and multicore where supported | TASK-060 and TASK-061 |
| 6 · InfraZero integration (H1.7) | Optional adapter supports explicit start, processes, file exchange, guest HTTP, shutdown and persistence. Core-only consumer fetches no Linux assets | TASK-056, TASK-058, TASK-060 |
| 7 · Distributed Linux (H1.6) | Explore service discovery, state sharing and resource sharing through an explicitly authorised peer transport design | Future research, outside the initial MVP and this workload experiment |

Use the [task index](../planning/TASK-INDEX.md) for ticket state and dependencies. A public Pages demo requires deployment authorisation and component-specific redistribution review.

## Initial research targets

These are targets to revisit after measurement. They do not define the initial Linux MVP gate.

| Metric | Proposed target |
|---|---|
| Baseline runtime infrastructure | Standard GitHub Pages, zero dedicated runtime servers and zero mandatory proxies |
| Base kernel cold boot | Under 5 seconds after assets are available |
| Warm application startup | Under 3 seconds |
| Guest memory configuration | 256–512 MiB |
| Simple local API latency | Under 100 ms |
| Persistence | Survives ordinary browser restarts |
| Desktop coverage | Two browser engines |
| Mobile coverage | One supported environment |

Record the pinned SDK and assets, exact browser/OS/device, cache conditions, sample counts, network observations and reproducible commands. Report unsupported environments, failed targets and unmeasured metrics. Consider image transfer, browser memory and quotas, storage eviction, tab closure, trusted workload boundaries and per-component licensing when deciding whether to adopt.
