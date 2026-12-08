const FRAME_LIMIT = 3;
const TIMEOUT_MS = 5000;

/** Run the observable InfraZero transport contract against one provider pair. */
export async function runTransportContract(provider, createPair) {
  const check = (name, condition, detail = "contract assertion failed") => {
    if (!condition) throw new Error(`[${provider}] ${name}: ${detail}`);
  };
  const [left, right] = await createPair();
  let removeMutator = () => {};
  let removeCollector = () => {};
  let removeLeftState = () => {};
  let removeRightState = () => {};

  try {
    check(
      "starts-connected",
      left.state === "connected" && right.state === "connected",
    );
    check(
      "exposes-frame-bound",
      left.maxMessageBytes === FRAME_LIMIT &&
        right.maxMessageBytes === FRAME_LIMIT,
      `expected both providers to advertise ${FRAME_LIMIT} bytes`,
    );

    const receiveFrames = (connection, count) => {
      const frames = [];
      let resolveFrames;
      let rejectFrames;
      const result = new Promise((resolve, reject) => {
        resolveFrames = resolve;
        rejectFrames = reject;
      });
      const timer = setTimeout(
        () => rejectFrames(new Error("receive timed out")),
        TIMEOUT_MS,
      );
      const unsubscribe = connection.onMessage((frame) => {
        frames.push([...frame]);
        if (frames.length === count) {
          clearTimeout(timer);
          unsubscribe();
          resolveFrames(frames);
        }
      });
      removeCollector = unsubscribe;
      return { result, frames, unsubscribe };
    };

    removeMutator = right.onMessage((frame) => {
      frame[0] = 99;
    });
    const rightFrames = receiveFrames(right, 2);
    await left.send(new Uint8Array([1, 2]));
    await left.send(new Uint8Array([2, 3]));
    const orderedRightFrames = await rightFrames.result;
    check(
      "ordered-bidirectional-bytes",
      JSON.stringify(orderedRightFrames) ===
        JSON.stringify([
          [1, 2],
          [2, 3],
        ]),
      `received ${JSON.stringify(orderedRightFrames)}`,
    );
    removeMutator();
    removeMutator = () => {};

    const leftFrames = receiveFrames(left, 1);
    await right.send(new Uint8Array([3, 2, 1]));
    const orderedLeftFrames = await leftFrames.result;
    check(
      "reverse-direction-bytes",
      JSON.stringify(orderedLeftFrames) === JSON.stringify([[3, 2, 1]]),
      `received ${JSON.stringify(orderedLeftFrames)}`,
    );

    const boundaryFrame = receiveFrames(right, 1);
    await left.send(new Uint8Array([0, 127, 255]));
    check(
      "maximum-frame-accepted",
      JSON.stringify(await boundaryFrame.result) ===
        JSON.stringify([[0, 127, 255]]),
    );

    let oversizeError;
    try {
      await left.send(new Uint8Array([0, 1, 2, 3]));
    } catch (error) {
      oversizeError = error;
    }
    check(
      "oversize-frame-rejected",
      oversizeError?.code === "message-too-large",
      `expected message-too-large, received ${oversizeError?.code ?? "no error"}`,
    );

    let removedHandlerCalls = 0;
    const removedHandler = right.onMessage(() => {
      removedHandlerCalls += 1;
    });
    removedHandler();
    removedHandler();
    const afterUnsubscribe = receiveFrames(right, 1);
    await left.send(new Uint8Array([7]));
    await afterUnsubscribe.result;
    check("unsubscribe-is-idempotent", removedHandlerCalls === 0);

    const leftStateChanges = [];
    const rightStateChanges = [];
    removeLeftState = left.onStateChange((change) =>
      leftStateChanges.push(change.state),
    );
    removeRightState = right.onStateChange((change) =>
      rightStateChanges.push(change.state),
    );
    await left.disconnect("transport contract complete");
    await waitFor(
      () => left.state === "disconnected" && right.state === "disconnected",
      "disconnect",
    );
    await left.disconnect("repeat disconnect");
    check(
      "disconnect-propagates",
      leftStateChanges.includes("disconnected") &&
        rightStateChanges.includes("disconnected"),
    );

    let terminalSendError;
    try {
      await right.send(new Uint8Array([1]));
    } catch (error) {
      terminalSendError = error;
    }
    check(
      "terminal-send-rejected",
      terminalSendError?.code === "not-connected",
      `expected not-connected, received ${terminalSendError?.code ?? "no error"}`,
    );

    return [
      "starts-connected",
      "exposes-frame-bound",
      "ordered-bidirectional-bytes",
      "reverse-direction-bytes",
      "maximum-frame-accepted",
      "oversize-frame-rejected",
      "unsubscribe-is-idempotent",
      "disconnect-propagates",
      "terminal-send-rejected",
    ];
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(`[${provider}]`))
      throw error;
    throw new Error(
      `[${provider}] contract-runner: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    removeMutator();
    removeCollector();
    removeLeftState();
    removeRightState();
    await Promise.allSettled([
      left.disconnect("contract cleanup"),
      right.disconnect("contract cleanup"),
    ]);
  }
}

function waitFor(predicate, label) {
  if (predicate()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out`)),
      TIMEOUT_MS,
    );
    const interval = setInterval(() => {
      if (!predicate()) return;
      clearTimeout(timer);
      clearInterval(interval);
      resolve();
    }, 10);
  });
}
