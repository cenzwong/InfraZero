import { createFrameStore } from "./asset-store.js";
import { createFrameRecovery } from "./recovery.js";

const store = createFrameStore({
  databaseName: "infrazero-recovery-browser-check",
});
const recovery = createFrameRecovery(store);
const stateLabel = document.querySelector("#state");
const result = document.querySelector("#result");
await recovery.load();
render();

document.querySelector("#add-revision").addEventListener("click", async () => {
  const revision = recovery.getState().revision + 1;
  const item = {
    id: `browser-check-${revision}`,
    kind: "url",
    url: `https://example.test/frame-${revision}.jpg`,
  };
  try {
    const outcome = await recovery.applySnapshot({
      type: "snapshot",
      revision,
      items: [...recovery.getState().items, item],
    });
    result.textContent = `Committed revision ${outcome.state.revision}. Reload the page to check restoration.`;
    render();
  } catch (error) {
    result.textContent = `Commit failed: ${error.message}`;
  }
});

document.querySelector("#missing-base").addEventListener("click", async () => {
  const current = recovery.getState();
  const response = await recovery.applyDelta({
    type: "delta",
    operationId: `missing-base-${current.revision}`,
    baseRevision: current.revision + 1,
    revision: current.revision + 2,
    operation: {
      kind: "add",
      item: {
        id: `never-applied-${current.revision}`,
        kind: "url",
        url: "https://example.test/missing-base.jpg",
      },
    },
  });
  result.textContent = JSON.stringify(response);
});

document
  .querySelector("#reload")
  .addEventListener("click", () => location.reload());

function render() {
  const state = recovery.getState();
  stateLabel.textContent = `Restored committed revision ${state.revision} with ${state.items.length} item(s).`;
}
