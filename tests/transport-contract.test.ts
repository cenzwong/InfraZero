import { describe, expect, it } from "vitest";
import { createInProcessTransportPair } from "../src/index.js";
import { runTransportContract } from "./transport-contract.js";

describe("shared transport contract", () => {
  it("passes against the in-process provider", async () => {
    const cases = await runTransportContract("in-process", async () =>
      createInProcessTransportPair(3),
    );
    expect(cases).toContain("ordered-bidirectional-bytes");
    expect(cases).toContain("disconnect-propagates");
  });
});
