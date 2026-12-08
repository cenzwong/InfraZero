import {
  applyPlaylistDelta,
  applyPlaylistSnapshot,
  createEmptyPlaylist,
} from "./playlist.js";

export function createFrameRecovery(store) {
  let state = createEmptyPlaylist();

  return {
    getState() {
      return state;
    },
    compareRevision(remoteRevision) {
      if (!Number.isSafeInteger(remoteRevision) || remoteRevision < 0) {
        throw new TypeError(
          "Remote revision must be a non-negative safe integer.",
        );
      }
      if (remoteRevision === state.revision) {
        return { status: "current", localRevision: state.revision };
      }
      if (remoteRevision < state.revision) {
        return {
          status: "remote-behind",
          localRevision: state.revision,
          remoteRevision,
        };
      }
      return {
        status: "snapshot-required",
        localRevision: state.revision,
        remoteRevision,
      };
    },
    async load() {
      const committed = await store.readCommitted();
      if (!committed) {
        state = createEmptyPlaylist();
        return state;
      }
      const snapshot = applyPlaylistSnapshot(createEmptyPlaylist(), {
        type: "snapshot",
        revision: committed.revision,
        items: committed.items,
      });
      state = {
        ...snapshot,
        recentOperations: Array.isArray(committed.recentOperations)
          ? committed.recentOperations.map((operation) => ({ ...operation }))
          : [],
      };
      return state;
    },
    async applySnapshot(snapshot, receivedAssets = [], sessionScope) {
      const next = applyPlaylistSnapshot(state, snapshot);
      if (next === state) return { status: "unchanged", state };
      await persist(next, receivedAssets, sessionScope);
      state = next;
      return { status: "committed", state };
    },
    async applyDelta(delta, receivedAssets = [], sessionScope) {
      let next;
      try {
        next = applyPlaylistDelta(state, delta);
      } catch (error) {
        if (error?.code === "missing-base") {
          return { status: "snapshot-required", revision: state.revision };
        }
        throw error;
      }
      if (next === state) return { status: "duplicate", state };
      await persist(next, receivedAssets, sessionScope);
      state = next;
      return { status: "committed", state };
    },
  };

  async function persist(next, receivedAssets, sessionScope) {
    if (sessionScope) {
      await sessionScope.commit(next, receivedAssets);
      return;
    }
    await store.commit(next, receivedAssets);
  }
}

export function createFrameSessionGate(store) {
  let activeScope;

  return {
    activate() {
      activeScope?.close();
      const controller = new AbortController();
      const cleanups = [];
      let closed = false;
      const scope = {
        signal: controller.signal,
        get isCurrent() {
          return activeScope === scope && !closed;
        },
        assertCurrent() {
          if (!scope.isCurrent) {
            throw new Error(
              "The authenticated frame session is no longer current.",
            );
          }
        },
        async commit(state, receivedAssets = []) {
          scope.assertCurrent();
          const committed = await store.commit(state, receivedAssets, {
            signal: controller.signal,
          });
          scope.assertCurrent();
          return committed;
        },
        trackCleanup(cleanup) {
          if (closed) {
            cleanup();
            return () => {};
          }
          let registered = true;
          const remove = () => {
            if (!registered) return;
            registered = false;
            const index = cleanups.indexOf(runCleanup);
            if (index >= 0) cleanups.splice(index, 1);
          };
          const runCleanup = () => {
            if (!registered) return;
            registered = false;
            cleanup();
          };
          cleanups.push(runCleanup);
          return remove;
        },
        trackSubscription(unsubscribe) {
          return scope.trackCleanup(unsubscribe);
        },
        trackTimer(timerId, clear = globalThis.clearTimeout) {
          return scope.trackCleanup(() => clear(timerId));
        },
        trackObjectURL(url, revoke = globalThis.URL?.revokeObjectURL) {
          if (revoke) return scope.trackCleanup(() => revoke(url));
          return () => {};
        },
        trackBuffer(bytes) {
          return scope.trackCleanup(() => bytes.fill(0));
        },
        trackPeer(peer) {
          return scope.trackCleanup(() => peer.close());
        },
        close() {
          if (closed) return;
          closed = true;
          controller.abort();
          if (activeScope === scope) activeScope = undefined;
          for (const cleanup of cleanups.splice(0).reverse()) {
            try {
              cleanup();
            } catch {
              // Cleanup is best-effort; continue releasing the remaining resources.
            }
          }
        },
      };
      activeScope = scope;
      return scope;
    },
    close() {
      activeScope?.close();
    },
  };
}
