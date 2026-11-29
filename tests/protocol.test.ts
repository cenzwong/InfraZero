import { describe, expect, it } from "vitest";
import {
  decodeEnvelope,
  DEFAULT_MAX_MESSAGE_BYTES,
  encodeEnvelope,
  MAX_ARRAY_ITEMS,
  MAX_OBJECT_PROPERTIES,
  MAX_VALUE_DEPTH,
  ProtocolCodecError,
  type ProtocolEnvelope,
} from "../src/protocol.js";
import {
  protocolV1GoldenRequest,
  protocolV1GoldenRequestJson,
} from "./fixtures/protocol-v1.js";

const envelopeSamples: readonly ProtocolEnvelope[] = [
  { version: 1, type: "hello", id: "h1", supportedVersions: [1] },
  { version: 1, type: "hello-ack", id: "h1", selectedVersion: 1 },
  {
    version: 1,
    type: "authenticate",
    id: "a1",
    phase: "challenge",
    payload: { nonce: "fresh" },
  },
  protocolV1GoldenRequest,
  { version: 1, type: "response", id: "r1", payload: { result: 42 } },
  {
    version: 1,
    type: "error",
    id: "r1",
    error: {
      code: "not-authorized",
      message: "Authentication is required.",
      retryable: false,
      outcome: "not-started",
    },
  },
  {
    version: 1,
    type: "event",
    id: "e1",
    name: "task.completed",
    payload: null,
  },
  { version: 1, type: "heartbeat", id: "b1" },
  { version: 1, type: "cancel", id: "c1", requestId: "r1" },
];

describe("version 1 protocol envelope codec", () => {
  it.each(envelopeSamples)("round-trips $type envelopes", (envelope) => {
    expect(decodeEnvelope(encodeEnvelope(envelope))).toEqual(envelope);
  });

  it("pins a deterministic JSON and binary golden fixture", () => {
    const encoded = encodeEnvelope(protocolV1GoldenRequest);
    expect(new TextDecoder().decode(encoded)).toBe(protocolV1GoldenRequestJson);
    expect(
      decodeEnvelope(new TextEncoder().encode(protocolV1GoldenRequestJson)),
    ).toEqual(protocolV1GoldenRequest);
  });

  it("sorts object keys deterministically and preserves tag-shaped user objects", () => {
    const first: ProtocolEnvelope = {
      version: 1,
      type: "event",
      id: "e1",
      name: "value",
      payload: { z: 1, $iz: "bytes", data: "not-a-wire-tag", a: 2 },
    };
    const second: ProtocolEnvelope = {
      ...first,
      payload: { a: 2, data: "not-a-wire-tag", $iz: "bytes", z: 1 },
    };
    expect(encodeEnvelope(first)).toEqual(encodeEnvelope(second));
    expect(decodeEnvelope(encodeEnvelope(first))).toEqual(first);
  });

  it("preserves an own __proto__ payload key without changing the result prototype", () => {
    const value = Object.create(null) as Record<string, unknown>;
    Object.defineProperty(value, "__proto__", {
      enumerable: true,
      value: "data",
    });
    const message: ProtocolEnvelope = {
      version: 1,
      type: "event",
      id: "e1",
      name: "safe-object",
      payload: value as ProtocolEnvelope & never,
    };
    const decoded = decodeEnvelope(encodeEnvelope(message));
    expect(decoded.type).toBe("event");
    if (
      decoded.type !== "event" ||
      typeof decoded.payload !== "object" ||
      decoded.payload === null
    ) {
      throw new Error("Expected object payload");
    }
    expect(Object.getPrototypeOf(decoded.payload)).toBe(Object.prototype);
    expect(Object.hasOwn(decoded.payload, "__proto__")).toBe(true);
    expect(
      Object.getOwnPropertyDescriptor(decoded.payload, "__proto__")?.value,
    ).toBe("data");
  });

  it("rejects unsupported protocol versions before application code handles them", () => {
    const bytes = new TextEncoder().encode(
      '{"version":2,"type":"heartbeat","id":"b1"}',
    );
    expect(() => decodeEnvelope(bytes)).toThrowError(
      expect.objectContaining({ code: "unsupported-version" }),
    );
  });

  it("rejects malformed JSON, UTF-8, envelope types, and extra fields", () => {
    const malformed = [
      new TextEncoder().encode("{"),
      Uint8Array.from([0xff]),
      new TextEncoder().encode('{"version":1,"type":"invoke","id":"x"}'),
      new TextEncoder().encode(
        '{"version":1,"type":"heartbeat","id":"x","engineId":"db"}',
      ),
    ];
    for (const bytes of malformed) {
      expect(() => decodeEnvelope(bytes)).toThrow(ProtocolCodecError);
    }
  });

  it("rejects invalid request, handshake, and structured error fields", () => {
    const invalid: unknown[] = [
      { version: 1, type: "request", id: "r1", method: "", payload: null },
      { version: 1, type: "hello", id: "h1", supportedVersions: [1, 1] },
      {
        version: 1,
        type: "error",
        id: "r1",
        error: {
          code: "bad",
          message: "failed",
          retryable: false,
          outcome: "maybe",
        },
      },
    ];
    for (const envelope of invalid) {
      expect(() => encodeEnvelope(envelope as ProtocolEnvelope)).toThrow(
        ProtocolCodecError,
      );
    }
  });

  it("enforces message-byte limits on encode and decode", () => {
    const message: ProtocolEnvelope = {
      version: 1,
      type: "event",
      id: "e1",
      name: "large",
      payload: "x".repeat(100),
    };
    const bytes = encodeEnvelope(message);
    expect(
      encodeEnvelope(message, { maxMessageBytes: bytes.byteLength }),
    ).toEqual(bytes);
    expect(() =>
      encodeEnvelope(message, { maxMessageBytes: bytes.byteLength - 1 }),
    ).toThrowError(expect.objectContaining({ code: "message-too-large" }));
    expect(() =>
      decodeEnvelope(new Uint8Array(33), { maxMessageBytes: 32 }),
    ).toThrowError(expect.objectContaining({ code: "message-too-large" }));
    expect(() => encodeEnvelope(message, { maxMessageBytes: 0 })).toThrow(
      RangeError,
    );
    expect(DEFAULT_MAX_MESSAGE_BYTES).toBe(64 * 1024);
  });

  it("rejects over-deep, overlarge, sparse, cyclic, and non-plain values", () => {
    let deep: unknown = "leaf";
    for (let index = 0; index < MAX_VALUE_DEPTH + 1; index += 1) deep = [deep];
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const sparse = new Array(1);
    const cases = [
      deep,
      new Array(MAX_ARRAY_ITEMS + 1).fill(null),
      Object.fromEntries(
        Array.from({ length: MAX_OBJECT_PROPERTIES + 1 }, (_, index) => [
          `key-${index}`,
          index,
        ]),
      ),
      sparse,
      cyclic,
      new Date(0),
      { value: undefined },
      { value: Number.NaN },
      {
        get value() {
          return 1;
        },
      },
      { value: 1n },
    ];
    for (const payload of cases) {
      const envelope: ProtocolEnvelope = {
        version: 1,
        type: "event",
        id: "e1",
        name: "invalid",
        payload: payload as ProtocolEnvelope & never,
      };
      expect(() => encodeEnvelope(envelope)).toThrow(ProtocolCodecError);
    }
  });

  it("rejects deeply nested raw JSON before parsing and malformed binary tags", () => {
    const tooDeep = new TextEncoder().encode(
      `{"version":1,"type":"event","id":"e1","name":"x","payload":${"[".repeat(140)}0${"]".repeat(140)}}`,
    );
    expect(() => decodeEnvelope(tooDeep)).toThrow(ProtocolCodecError);

    const malformedBytes = new TextEncoder().encode(
      '{"version":1,"type":"event","id":"e1","name":"x","payload":{"$iz":"bytes","data":"A"}}',
    );
    expect(() => decodeEnvelope(malformedBytes)).toThrow(ProtocolCodecError);
  });

  it("enforces the aggregate value-count budget and unique object keys", () => {
    const payload = Array.from({ length: 4 }, () =>
      Array.from({ length: MAX_ARRAY_ITEMS }, () => null),
    );
    const envelope: ProtocolEnvelope = {
      version: 1,
      type: "event",
      id: "e1",
      name: "large-collection",
      payload,
    };
    expect(() => encodeEnvelope(envelope)).toThrowError(
      expect.objectContaining({ code: "invalid-value" }),
    );

    const duplicateKeys = new TextEncoder().encode(
      '{"version":1,"type":"event","id":"e1","name":"x","payload":{"$iz":"object","entries":[["a",1],["a",2]]}}',
    );
    expect(() => decodeEnvelope(duplicateKeys)).toThrowError(
      expect.objectContaining({ code: "invalid-value" }),
    );

    const wirePayload = {
      $iz: "array",
      data: Array.from({ length: 4 }, () => ({
        $iz: "array",
        data: Array.from({ length: MAX_ARRAY_ITEMS }, () => null),
      })),
    };
    const overBudgetWire = new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        type: "event",
        id: "e1",
        name: "too-many-values",
        payload: wirePayload,
      }),
    );
    expect(() => decodeEnvelope(overBudgetWire)).toThrowError(
      expect.objectContaining({ code: "invalid-value" }),
    );
  });
});
