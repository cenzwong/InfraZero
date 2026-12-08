import {
  createPeerIdentity,
  fingerprintPublicKeyBytes,
  signPeerIdentity,
  verifyPeerIdentitySignature,
  type PeerIdentity,
} from "./identity.js";

export interface IndexedDBPeerIdentityStoreOptions {
  readonly databaseName?: string;
  readonly crypto?: Crypto;
  readonly indexedDB?: IDBFactory;
}

export interface PeerIdentityStore {
  /** Load and integrity-check a persisted identity, returning undefined when absent. */
  load(name: string): Promise<PeerIdentity | undefined>;
  /** Atomically load an existing identity or create and persist one. */
  getOrCreate(name: string): Promise<PeerIdentity>;
  /** Remove the named key record. This is not a secure-erasure guarantee. */
  remove(name: string): Promise<void>;
  close(): void;
}

interface IdentityRecord {
  readonly name: string;
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
  readonly publicKeySpki: ArrayBuffer;
  readonly fingerprint: string;
}

/** Open a small IndexedDB store for non-extractable browser identity CryptoKeys. */
export async function openIndexedDBPeerIdentityStore(
  options: IndexedDBPeerIdentityStoreOptions = {},
): Promise<PeerIdentityStore> {
  const cryptoProvider = options.crypto ?? globalThis.crypto;
  const factory = options.indexedDB ?? globalThis.indexedDB;
  if (!factory) throw new Error("IndexedDB is unavailable in this browser");
  const databaseName = options.databaseName ?? "infrazero-identities";
  if (databaseName.length === 0 || databaseName.length > 128) {
    throw new TypeError(
      "databaseName must contain between 1 and 128 characters",
    );
  }
  const database = await openDatabase(factory, databaseName);
  database.onversionchange = () => database.close();

  return {
    async load(name) {
      validateName(name);
      const transaction = database.transaction("identities", "readonly");
      const request = transaction
        .objectStore("identities")
        .get(name) as IDBRequest<IdentityRecord | undefined>;
      const result = await requestResult(request);
      await transactionComplete(transaction);
      if (!result) return undefined;
      return validateRecord(result, name, cryptoProvider);
    },
    async getOrCreate(name) {
      validateName(name);
      const candidate = await createPeerIdentity(cryptoProvider);
      const transaction = database.transaction("identities", "readwrite");
      const store = transaction.objectStore("identities");
      const request = store.get(name) as IDBRequest<IdentityRecord | undefined>;
      let selected: IdentityRecord | undefined;
      request.onsuccess = () => {
        if (request.result) {
          selected = request.result;
          return;
        }
        selected = toRecord(name, candidate);
        store.add(selected);
      };
      await transactionComplete(transaction);
      if (!selected)
        throw new Error("IndexedDB identity transaction returned no record");
      return validateRecord(selected, name, cryptoProvider);
    },
    async remove(name) {
      validateName(name);
      const transaction = database.transaction("identities", "readwrite");
      transaction.objectStore("identities").delete(name);
      await transactionComplete(transaction);
    },
    close() {
      database.close();
    },
  };
}

async function validateRecord(
  record: IdentityRecord,
  expectedName: string,
  cryptoProvider: Crypto,
): Promise<PeerIdentity> {
  if (
    record.name !== expectedName ||
    !isCryptoKey(record.publicKey) ||
    !isCryptoKey(record.privateKey) ||
    record.privateKey.extractable ||
    record.privateKey.algorithm.name !== "ECDSA" ||
    record.publicKey.algorithm.name !== "ECDSA" ||
    (record.privateKey.algorithm as EcKeyAlgorithm).namedCurve !== "P-256" ||
    (record.publicKey.algorithm as EcKeyAlgorithm).namedCurve !== "P-256" ||
    record.privateKey.type !== "private" ||
    record.publicKey.type !== "public" ||
    !record.privateKey.usages.includes("sign") ||
    !record.publicKey.usages.includes("verify")
  ) {
    throw new Error("Persisted peer identity failed integrity validation");
  }
  const publicKeySpki = new Uint8Array(
    await cryptoProvider.subtle.exportKey("spki", record.publicKey),
  );
  if (
    !equalBytes(publicKeySpki, new Uint8Array(record.publicKeySpki)) ||
    (await fingerprintPublicKeyBytes(publicKeySpki, cryptoProvider)) !==
      record.fingerprint
  ) {
    throw new Error("Persisted peer identity public key is inconsistent");
  }
  const identity: PeerIdentity = {
    publicKey: record.publicKey,
    privateKey: record.privateKey,
    publicKeySpki,
    fingerprint: record.fingerprint,
  };
  const challenge = cryptoProvider.getRandomValues(new Uint8Array(32));
  const signature = await signPeerIdentity(
    identity,
    "identity.store.check.v1",
    challenge,
    cryptoProvider,
  );
  if (
    !(await verifyPeerIdentitySignature(
      {
        publicKey: identity.publicKey,
        fingerprint: identity.fingerprint,
        publicKeySpki: identity.publicKeySpki,
      },
      "identity.store.check.v1",
      challenge,
      signature,
      cryptoProvider,
    ))
  ) {
    throw new Error("Persisted peer identity key pair does not match");
  }
  return identity;
}

function toRecord(name: string, identity: PeerIdentity): IdentityRecord {
  return {
    name,
    publicKey: identity.publicKey,
    privateKey: identity.privateKey,
    publicKeySpki: identity.publicKeySpki.slice().buffer as ArrayBuffer,
    fingerprint: identity.fingerprint,
  };
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("identities")) {
        database.createObjectStore("identities", { keyPath: "name" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB open failed"));
    request.onblocked = () =>
      reject(new Error("IndexedDB identity store upgrade is blocked"));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function validateName(name: string): void {
  if (
    typeof name !== "string" ||
    name.trim().length === 0 ||
    name.length > 128
  ) {
    throw new TypeError(
      "Identity name must contain between 1 and 128 non-whitespace characters",
    );
  }
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

function isCryptoKey(value: unknown): value is CryptoKey {
  return (
    typeof value === "object" &&
    value !== null &&
    "algorithm" in value &&
    "extractable" in value &&
    "type" in value &&
    "usages" in value &&
    Array.isArray(value.usages)
  );
}
