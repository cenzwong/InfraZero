export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_MAX_MESSAGE_BYTES = 64 * 1024;
export const MAX_VALUE_DEPTH = 32;
export const MAX_VALUE_COUNT = 4096;
export const MAX_ARRAY_ITEMS = 1024;
export const MAX_OBJECT_PROPERTIES = 256;
export const MAX_STRING_BYTES = 16 * 1024;
export const MAX_FIELD_LENGTH = 128;
const MAX_WIRE_DEPTH = 128;

export type ProtocolValue =
  | null
  | boolean
  | number
  | string
  | Uint8Array
  | readonly ProtocolValue[]
  | { readonly [key: string]: ProtocolValue };

export type OperationOutcome = "not-started" | "unknown" | "completed";

export interface ProtocolError {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
  readonly outcome: OperationOutcome;
}

interface EnvelopeBase {
  readonly version: typeof PROTOCOL_VERSION;
  readonly id: string;
}

export type ProtocolEnvelope =
  | (EnvelopeBase & {
      readonly type: "hello";
      readonly supportedVersions: readonly number[];
    })
  | (EnvelopeBase & {
      readonly type: "hello-ack";
      readonly selectedVersion: number;
    })
  | (EnvelopeBase & {
      readonly type: "authenticate";
      readonly phase: "challenge" | "proof";
      readonly payload: ProtocolValue;
    })
  | (EnvelopeBase & {
      readonly type: "request";
      readonly method: string;
      readonly payload: ProtocolValue;
    })
  | (EnvelopeBase & {
      readonly type: "response";
      readonly payload: ProtocolValue;
    })
  | (EnvelopeBase & {
      readonly type: "error";
      readonly error: ProtocolError;
    })
  | (EnvelopeBase & {
      readonly type: "event";
      readonly name: string;
      readonly payload: ProtocolValue;
    })
  | (EnvelopeBase & { readonly type: "heartbeat" })
  | (EnvelopeBase & {
      readonly type: "cancel";
      readonly requestId: string;
    });

export type ProtocolCodecErrorCode =
  | "invalid-envelope"
  | "invalid-value"
  | "invalid-utf8"
  | "message-too-large"
  | "unsupported-version";

export class ProtocolCodecError extends Error {
  constructor(
    readonly code: ProtocolCodecErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ProtocolCodecError";
  }
}

export interface ProtocolCodecOptions {
  readonly maxMessageBytes?: number;
}

type WireValue =
  | null
  | boolean
  | number
  | string
  | { readonly $iz: "bytes"; readonly data: string }
  | { readonly $iz: "array"; readonly data: readonly WireValue[] }
  | {
      readonly $iz: "object";
      readonly entries: readonly (readonly [string, WireValue])[];
    };

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const BASE64URL =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function encodeEnvelope(
  envelope: ProtocolEnvelope,
  options: ProtocolCodecOptions = {},
): Uint8Array {
  const maxMessageBytes = readMaxMessageBytes(options.maxMessageBytes);
  validateEnvelope(envelope);
  const wire = toWireEnvelope(envelope);
  const bytes = encoder.encode(JSON.stringify(wire));
  if (bytes.byteLength > maxMessageBytes) {
    throw new ProtocolCodecError(
      "message-too-large",
      `Encoded message exceeds the ${maxMessageBytes}-byte limit.`,
    );
  }
  return bytes;
}

export function decodeEnvelope(
  bytes: Uint8Array,
  options: ProtocolCodecOptions = {},
): ProtocolEnvelope {
  const maxMessageBytes = readMaxMessageBytes(options.maxMessageBytes);
  if (!(bytes instanceof Uint8Array)) {
    throw new ProtocolCodecError("invalid-envelope", "Message must be bytes.");
  }
  if (bytes.byteLength > maxMessageBytes) {
    throw new ProtocolCodecError(
      "message-too-large",
      `Message exceeds the ${maxMessageBytes}-byte limit.`,
    );
  }

  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    throw new ProtocolCodecError("invalid-utf8", "Message is not valid UTF-8.");
  }
  assertWireDepth(text);

  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new ProtocolCodecError(
      "invalid-envelope",
      "Message is not valid JSON.",
    );
  }
  return fromWireEnvelope(input);
}

function readMaxMessageBytes(value: number | undefined): number {
  const maximum = value ?? DEFAULT_MAX_MESSAGE_BYTES;
  if (!Number.isSafeInteger(maximum) || maximum < 1) {
    throw new RangeError("maxMessageBytes must be a positive safe integer");
  }
  return maximum;
}

function toWireEnvelope(envelope: ProtocolEnvelope): unknown {
  switch (envelope.type) {
    case "hello":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        supportedVersions: [...envelope.supportedVersions],
      };
    case "hello-ack":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        selectedVersion: envelope.selectedVersion,
      };
    case "authenticate":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        phase: envelope.phase,
        payload: toWireValue(envelope.payload),
      };
    case "request":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        method: envelope.method,
        payload: toWireValue(envelope.payload),
      };
    case "response":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        payload: toWireValue(envelope.payload),
      };
    case "error":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        error: {
          code: envelope.error.code,
          message: envelope.error.message,
          retryable: envelope.error.retryable,
          outcome: envelope.error.outcome,
        },
      };
    case "event":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        name: envelope.name,
        payload: toWireValue(envelope.payload),
      };
    case "heartbeat":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
      };
    case "cancel":
      return {
        version: envelope.version,
        type: envelope.type,
        id: envelope.id,
        requestId: envelope.requestId,
      };
  }
}

function toWireValue(value: ProtocolValue): WireValue {
  const active = new WeakSet<object>();
  let valueCount = 0;

  const visit = (current: unknown, depth: number): WireValue => {
    valueCount += 1;
    if (valueCount > MAX_VALUE_COUNT) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value contains too many items.",
      );
    }
    if (depth > MAX_VALUE_DEPTH) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value is nested too deeply.",
      );
    }
    if (
      current === null ||
      typeof current === "boolean" ||
      typeof current === "string"
    ) {
      if (typeof current === "string") validateStringBytes(current);
      return current;
    }
    if (typeof current === "number") {
      if (!Number.isFinite(current)) {
        throw new ProtocolCodecError(
          "invalid-value",
          "Numbers must be finite.",
        );
      }
      return current;
    }
    if (current instanceof Uint8Array) {
      return { $iz: "bytes", data: encodeBase64Url(current) };
    }
    if (typeof current !== "object" || current === null) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value contains an unsupported type.",
      );
    }
    if (active.has(current)) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value must not be cyclic.",
      );
    }
    active.add(current);
    try {
      if (Array.isArray(current)) {
        if (current.length > MAX_ARRAY_ITEMS) {
          throw new ProtocolCodecError(
            "invalid-value",
            `Arrays cannot exceed ${MAX_ARRAY_ITEMS} items.`,
          );
        }
        const arrayKeys = Reflect.ownKeys(current);
        if (
          arrayKeys.length !== current.length + 1 ||
          arrayKeys.some(
            (key) =>
              key !== "length" &&
              (typeof key !== "string" || !/^(0|[1-9]\d*)$/.test(key)),
          )
        ) {
          throw new ProtocolCodecError(
            "invalid-value",
            "Arrays cannot contain extra properties.",
          );
        }
        const items: WireValue[] = [];
        for (let index = 0; index < current.length; index += 1) {
          if (!Object.hasOwn(current, index)) {
            throw new ProtocolCodecError(
              "invalid-value",
              "Arrays cannot contain empty slots.",
            );
          }
          items.push(visit(current[index], depth + 1));
        }
        return {
          $iz: "array",
          data: items,
        };
      }
      const prototype = Object.getPrototypeOf(current);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new ProtocolCodecError(
          "invalid-value",
          "Objects must be plain records.",
        );
      }
      const keys = Reflect.ownKeys(current);
      if (keys.length > MAX_OBJECT_PROPERTIES) {
        throw new ProtocolCodecError(
          "invalid-value",
          `Objects cannot exceed ${MAX_OBJECT_PROPERTIES} properties.`,
        );
      }
      const entries: (readonly [string, WireValue])[] = [];
      for (const key of keys) {
        if (typeof key !== "string") {
          throw new ProtocolCodecError(
            "invalid-value",
            "Objects cannot contain symbol properties.",
          );
        }
        validateField(key, "Object key");
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (!descriptor?.enumerable || !("value" in descriptor)) {
          throw new ProtocolCodecError(
            "invalid-value",
            "Objects must contain only enumerable data properties.",
          );
        }
        entries.push([key, visit(descriptor.value, depth + 1)]);
      }
      entries.sort(([a], [b]) => compareStrings(a, b));
      return { $iz: "object", entries };
    } finally {
      active.delete(current);
    }
  };

  return visit(value, 0);
}

function fromWireEnvelope(input: unknown): ProtocolEnvelope {
  const envelope = requireRecord(input, "Envelope");
  if (envelope.version !== PROTOCOL_VERSION) {
    if (Number.isSafeInteger(envelope.version)) {
      throw new ProtocolCodecError(
        "unsupported-version",
        `Protocol version ${String(envelope.version)} is not supported.`,
      );
    }
    throw new ProtocolCodecError(
      "invalid-envelope",
      "Envelope version is invalid.",
    );
  }
  const type = requireField(envelope.type, "Message type");
  const id = requireField(envelope.id, "Message ID");
  switch (type) {
    case "hello":
      requireExactKeys(envelope, [
        "version",
        "type",
        "id",
        "supportedVersions",
      ]);
      if (!Array.isArray(envelope.supportedVersions)) {
        return invalidEnvelope("supportedVersions must be an array.");
      }
      if (
        envelope.supportedVersions.length === 0 ||
        envelope.supportedVersions.length > 8 ||
        envelope.supportedVersions.some(
          (version) =>
            !Number.isSafeInteger(version) || (version as number) < 1,
        ) ||
        new Set(envelope.supportedVersions).size !==
          envelope.supportedVersions.length
      ) {
        return invalidEnvelope(
          "supportedVersions must contain 1 to 8 unique versions.",
        );
      }
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        supportedVersions: envelope.supportedVersions as number[],
      };
    case "hello-ack":
      requireExactKeys(envelope, ["version", "type", "id", "selectedVersion"]);
      if (
        !Number.isSafeInteger(envelope.selectedVersion) ||
        (envelope.selectedVersion as number) < 1
      ) {
        return invalidEnvelope(
          "selectedVersion must be a positive safe integer.",
        );
      }
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        selectedVersion: envelope.selectedVersion as number,
      };
    case "authenticate":
      requireExactKeys(envelope, ["version", "type", "id", "phase", "payload"]);
      if (envelope.phase !== "challenge" && envelope.phase !== "proof") {
        return invalidEnvelope("Authentication phase is invalid.");
      }
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        phase: envelope.phase,
        payload: fromWireValue(envelope.payload),
      };
    case "request":
      requireExactKeys(envelope, [
        "version",
        "type",
        "id",
        "method",
        "payload",
      ]);
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        method: requireField(envelope.method, "Method"),
        payload: fromWireValue(envelope.payload),
      };
    case "response":
      requireExactKeys(envelope, ["version", "type", "id", "payload"]);
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        payload: fromWireValue(envelope.payload),
      };
    case "error": {
      requireExactKeys(envelope, ["version", "type", "id", "error"]);
      const error = requireRecord(envelope.error, "Error");
      requireExactKeys(error, ["code", "message", "retryable", "outcome"]);
      const code = requireField(error.code, "Error code");
      const message = requireString(error.message, "Error message");
      validateStringBytes(message);
      if (message.length > 512 || typeof error.retryable !== "boolean") {
        return invalidEnvelope("Error fields are invalid.");
      }
      if (
        error.outcome !== "not-started" &&
        error.outcome !== "unknown" &&
        error.outcome !== "completed"
      ) {
        return invalidEnvelope("Error outcome is invalid.");
      }
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        error: {
          code,
          message,
          retryable: error.retryable,
          outcome: error.outcome,
        },
      };
    }
    case "event":
      requireExactKeys(envelope, ["version", "type", "id", "name", "payload"]);
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        name: requireField(envelope.name, "Event name"),
        payload: fromWireValue(envelope.payload),
      };
    case "heartbeat":
      requireExactKeys(envelope, ["version", "type", "id"]);
      return { version: PROTOCOL_VERSION, type, id };
    case "cancel":
      requireExactKeys(envelope, ["version", "type", "id", "requestId"]);
      return {
        version: PROTOCOL_VERSION,
        type,
        id,
        requestId: requireField(envelope.requestId, "Request ID"),
      };
    default:
      throw new ProtocolCodecError(
        "invalid-envelope",
        `Message type ${type} is not supported.`,
      );
  }
}

function fromWireValue(input: unknown): ProtocolValue {
  let valueCount = 0;

  const visit = (current: unknown, depth: number): ProtocolValue => {
    valueCount += 1;
    if (valueCount > MAX_VALUE_COUNT) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value contains too many items.",
      );
    }
    if (depth > MAX_VALUE_DEPTH) {
      throw new ProtocolCodecError(
        "invalid-value",
        "Value is nested too deeply.",
      );
    }
    if (
      current === null ||
      typeof current === "boolean" ||
      typeof current === "number" ||
      typeof current === "string"
    ) {
      if (typeof current === "number" && !Number.isFinite(current)) {
        throw new ProtocolCodecError(
          "invalid-value",
          "Numbers must be finite.",
        );
      }
      if (typeof current === "string") validateStringBytes(current);
      return current;
    }
    const record = requireWireRecord(current, "Encoded value");
    if (record.$iz === "bytes") {
      requireExactKeys(record, ["$iz", "data"]);
      if (typeof record.data !== "string") {
        return invalidValue("Encoded bytes must contain base64url data.");
      }
      return decodeBase64Url(record.data);
    }
    if (record.$iz === "array") {
      requireExactKeys(record, ["$iz", "data"]);
      if (!Array.isArray(record.data) || record.data.length > MAX_ARRAY_ITEMS) {
        return invalidValue(
          `Encoded arrays cannot exceed ${MAX_ARRAY_ITEMS} items.`,
        );
      }
      return record.data.map((item) => visit(item, depth + 1));
    }
    if (record.$iz === "object") {
      requireExactKeys(record, ["$iz", "entries"]);
      if (
        !Array.isArray(record.entries) ||
        record.entries.length > MAX_OBJECT_PROPERTIES
      ) {
        return invalidValue(
          `Encoded objects cannot exceed ${MAX_OBJECT_PROPERTIES} properties.`,
        );
      }
      const result: Record<string, ProtocolValue> = {};
      let previousKey: string | undefined;
      for (const entry of record.entries) {
        if (!Array.isArray(entry) || entry.length !== 2) {
          return invalidValue(
            "Encoded object entries must be key/value pairs.",
          );
        }
        const [key, item] = entry;
        validateField(key, "Object key");
        if (
          previousKey !== undefined &&
          compareStrings(previousKey, key) >= 0
        ) {
          return invalidValue("Encoded object keys must be unique and sorted.");
        }
        previousKey = key;
        Object.defineProperty(result, key, {
          configurable: true,
          enumerable: true,
          value: visit(item, depth + 1),
          writable: true,
        });
      }
      return result;
    }
    return invalidValue("Encoded value uses an unknown tag.");
  };

  return visit(input, 0);
}

function validateEnvelope(
  envelope: unknown,
): asserts envelope is ProtocolEnvelope {
  const record = requireRecord(envelope, "Envelope");
  if (record.version !== PROTOCOL_VERSION) {
    throw new ProtocolCodecError(
      "unsupported-version",
      `Protocol version must be ${PROTOCOL_VERSION}.`,
    );
  }
  const type = requireField(record.type, "Message type");
  requireField(record.id, "Message ID");
  switch (type) {
    case "hello":
      requireExactKeys(record, ["version", "type", "id", "supportedVersions"]);
      if (
        !Array.isArray(record.supportedVersions) ||
        record.supportedVersions.length === 0 ||
        record.supportedVersions.length > 8 ||
        record.supportedVersions.some(
          (version) =>
            !Number.isSafeInteger(version) || (version as number) < 1,
        ) ||
        new Set(record.supportedVersions).size !==
          record.supportedVersions.length
      ) {
        return invalidEnvelope(
          "supportedVersions must contain 1 to 8 unique versions.",
        );
      }
      return;
    case "hello-ack":
      requireExactKeys(record, ["version", "type", "id", "selectedVersion"]);
      if (
        !Number.isSafeInteger(record.selectedVersion) ||
        (record.selectedVersion as number) < 1
      ) {
        return invalidEnvelope(
          "selectedVersion must be a positive safe integer.",
        );
      }
      return;
    case "authenticate":
      requireExactKeys(record, ["version", "type", "id", "phase", "payload"]);
      if (record.phase !== "challenge" && record.phase !== "proof") {
        return invalidEnvelope("Authentication phase is invalid.");
      }
      return;
    case "request":
      requireExactKeys(record, ["version", "type", "id", "method", "payload"]);
      validateField(record.method, "Method");
      return;
    case "response":
      requireExactKeys(record, ["version", "type", "id", "payload"]);
      return;
    case "error": {
      requireExactKeys(record, ["version", "type", "id", "error"]);
      const error = requireRecord(record.error, "Error");
      requireExactKeys(error, ["code", "message", "retryable", "outcome"]);
      validateField(error.code, "Error code");
      if (
        typeof error.message !== "string" ||
        error.message.length > 512 ||
        typeof error.retryable !== "boolean" ||
        (error.outcome !== "not-started" &&
          error.outcome !== "unknown" &&
          error.outcome !== "completed")
      ) {
        return invalidEnvelope("Error fields are invalid.");
      }
      validateStringBytes(error.message);
      return;
    }
    case "event":
      requireExactKeys(record, ["version", "type", "id", "name", "payload"]);
      validateField(record.name, "Event name");
      return;
    case "heartbeat":
      requireExactKeys(record, ["version", "type", "id"]);
      return;
    case "cancel":
      requireExactKeys(record, ["version", "type", "id", "requestId"]);
      validateField(record.requestId, "Request ID");
      return;
    default:
      throw new ProtocolCodecError(
        "invalid-envelope",
        `Message type ${type} is not supported.`,
      );
  }
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  ) {
    throw new ProtocolCodecError(
      "invalid-envelope",
      `${label} must be a plain object.`,
    );
  }
  return value as Record<string, unknown>;
}

function requireWireRecord(
  value: unknown,
  label: string,
): Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  ) {
    throw new ProtocolCodecError(
      "invalid-value",
      `${label} must be a tagged object.`,
    );
  }
  return value as Record<string, unknown>;
}

function requireExactKeys(
  record: Record<string, unknown>,
  expected: readonly string[],
): void {
  const actual = Reflect.ownKeys(record);
  if (
    actual.length !== expected.length ||
    actual.some((key) => typeof key !== "string" || !expected.includes(key))
  ) {
    throw new ProtocolCodecError(
      "invalid-envelope",
      "Envelope contains missing or unsupported fields.",
    );
  }
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new ProtocolCodecError(
      "invalid-envelope",
      `${label} must be a string.`,
    );
  }
  return value;
}

function requireField(value: unknown, label: string): string {
  validateField(value, label);
  return value;
}

function validateField(value: unknown, label: string): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > MAX_FIELD_LENGTH
  ) {
    throw new ProtocolCodecError(
      "invalid-envelope",
      `${label} must be a non-empty string of at most ${MAX_FIELD_LENGTH} characters.`,
    );
  }
  validateStringBytes(value);
}

function validateStringBytes(value: string): void {
  if (encoder.encode(value).byteLength > MAX_STRING_BYTES) {
    throw new ProtocolCodecError(
      "invalid-value",
      `Strings cannot exceed ${MAX_STRING_BYTES} UTF-8 bytes.`,
    );
  }
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function invalidEnvelope<T>(message: string): T {
  throw new ProtocolCodecError("invalid-envelope", message);
}

function invalidValue<T>(message: string): T {
  throw new ProtocolCodecError("invalid-value", message);
}

function assertWireDepth(text: string): void {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (const character of text) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }
    if (character === '"') {
      inString = true;
    } else if (character === "{" || character === "[") {
      depth += 1;
      if (depth > MAX_WIRE_DEPTH) {
        throw new ProtocolCodecError(
          "invalid-value",
          "Encoded message is nested too deeply.",
        );
      }
    } else if (character === "}" || character === "]") {
      depth -= 1;
    }
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  let result = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    result += BASE64URL[first >> 2];
    result += BASE64URL[((first & 3) << 4) | ((second ?? 0) >> 4)];
    if (second !== undefined) {
      result += BASE64URL[((second & 15) << 2) | ((third ?? 0) >> 6)];
    }
    if (third !== undefined) result += BASE64URL[third & 63];
  }
  return result;
}

function decodeBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) {
    return invalidValue("Encoded bytes are not valid base64url.");
  }
  const bytes = new Uint8Array(Math.floor((value.length * 3) / 4));
  let outputIndex = 0;
  for (let index = 0; index < value.length; index += 4) {
    const first = BASE64URL.indexOf(value[index] ?? "");
    const second = BASE64URL.indexOf(value[index + 1] ?? "");
    const thirdCharacter = value[index + 2];
    const fourthCharacter = value[index + 3];
    const third =
      thirdCharacter === undefined ? 0 : BASE64URL.indexOf(thirdCharacter);
    const fourth =
      fourthCharacter === undefined ? 0 : BASE64URL.indexOf(fourthCharacter);
    if (first < 0 || second < 0 || third < 0 || fourth < 0) {
      return invalidValue("Encoded bytes are not valid base64url.");
    }
    bytes[outputIndex++] = (first << 2) | (second >> 4);
    if (thirdCharacter !== undefined) {
      bytes[outputIndex++] = ((second & 15) << 4) | (third >> 2);
    }
    if (fourthCharacter !== undefined) {
      bytes[outputIndex++] = ((third & 3) << 6) | fourth;
    }
  }
  const result = bytes.subarray(0, outputIndex);
  if (encodeBase64Url(result) !== value) {
    return invalidValue("Encoded bytes are not canonical base64url.");
  }
  return result;
}
