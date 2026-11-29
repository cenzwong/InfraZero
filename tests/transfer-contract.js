/** Run a representative digest-checked binary transfer on one byte connection pair. */
export async function runBinaryTransferContract(
  createPair,
  createTransferPeer,
  label,
) {
  const [leftConnection, rightConnection] = await createPair();
  const options = { chunkBytes: 16 * 1024, maxTransferBytes: 512 * 1024 };
  const left = createTransferPeer(leftConnection, options);
  const right = createTransferPeer(rightConnection, options);
  const asset = new Uint8Array(256 * 1024 + 37);
  for (let index = 0; index < asset.byteLength; index += 1) {
    asset[index] = (index * 31 + 7) & 0xff;
  }
  let received;
  let resolveReceived;
  const delivery = new Promise((resolve) => {
    resolveReceived = resolve;
  });
  right.onTransfer((transfer) => {
    received = transfer;
    resolveReceived(transfer);
  });

  try {
    let lastProgress = 0;
    const receipt = await left.send(asset, {
      onProgress({ bytesSent }) {
        if (bytesSent <= lastProgress)
          throw new Error("transfer progress did not increase");
        lastProgress = bytesSent;
      },
    });
    const transfer = await timeout(delivery, `${label} transfer`);
    if (transfer.size !== asset.byteLength)
      throw new Error("received length mismatch");
    if (!equalBytes(transfer.bytes, asset))
      throw new Error("received bytes differ from source");
    if (receipt.sha256 !== transfer.sha256)
      throw new Error("sender/receiver digest mismatch");
    if (lastProgress !== asset.byteLength)
      throw new Error("progress did not reach total length");
    return {
      label,
      bytes: asset.byteLength,
      sha256: transfer.sha256,
      chunkBytes: options.chunkBytes,
    };
  } finally {
    left.close();
    right.close();
    await Promise.allSettled([
      leftConnection.disconnect("transfer contract cleanup"),
      rightConnection.disconnect("transfer contract cleanup"),
    ]);
    void received;
  }
}

function equalBytes(left, right) {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function timeout(promise, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out`)), 5000),
    ),
  ]);
}
