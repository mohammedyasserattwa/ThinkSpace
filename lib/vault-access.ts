import { z } from "zod";
import { decrypt, encrypt, KEY_ITERATIONS, randomSalt, type EncryptedValue } from "./vault-crypto";

export const PIN_ATTEMPT_LIMIT = 5;
export const REMEMBER_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export interface PinAccess {
  salt: ArrayBuffer;
  deviceKey: CryptoKey;
  wrappedKey: EncryptedValue;
  failedAttempts: number;
}

export interface PlatformAccess {
  credentialId: ArrayBuffer;
  salt: ArrayBuffer;
  wrappedKey: EncryptedValue;
}

export interface VaultAccess {
  version: 1;
  vaultSalt: ArrayBuffer;
  pin?: PinAccess;
  platform?: PlatformAccess;
  remembered?: { key: CryptoKey; expiresAt: number };
}

const bufferSchema = (length: number) =>
  z.instanceof(ArrayBuffer).refine((value) => value.byteLength === length);
const encryptedSchema = z.object({
  iv: bufferSchema(12),
  ciphertext: bufferSchema(48),
});
const cryptoKeySchema = z.custom<CryptoKey>((value) =>
  typeof CryptoKey !== "undefined" && value instanceof CryptoKey,
);
const aesKeySchema = cryptoKeySchema.refine((key) =>
  !key.extractable && key.type === "secret" && key.algorithm.name === "AES-GCM" &&
  "length" in key.algorithm && key.algorithm.length === 256 &&
  key.usages.length === 2 && key.usages.includes("encrypt") && key.usages.includes("decrypt"),
);
const accessSchema = z.object({
  version: z.literal(1),
  vaultSalt: bufferSchema(16),
  pin: z.object({
    salt: bufferSchema(16),
    deviceKey: cryptoKeySchema.refine((key) =>
      !key.extractable && key.type === "secret" && key.algorithm.name === "HMAC" &&
      "hash" in key.algorithm && typeof key.algorithm.hash === "object" &&
      key.algorithm.hash !== null && "name" in key.algorithm.hash &&
      key.algorithm.hash.name === "SHA-256" &&
      key.usages.length === 1 && key.usages.includes("sign"),
    ),
    wrappedKey: encryptedSchema,
    failedAttempts: z.number().int().min(0).max(PIN_ATTEMPT_LIMIT),
  }).optional(),
  platform: z.object({
    credentialId: z.instanceof(ArrayBuffer).refine((value) => value.byteLength > 0 && value.byteLength <= 1024),
    salt: bufferSchema(16),
    wrappedKey: encryptedSchema,
  }).optional(),
  remembered: z.object({
    key: aesKeySchema,
    expiresAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  }).optional(),
});

export function equalBytes(a: ArrayBuffer, b: ArrayBuffer) {
  return a.byteLength === b.byteLength &&
    new Uint8Array(a).every((value, index) => value === new Uint8Array(b)[index]);
}

export function validateAccess(access: VaultAccess, vaultSalt: ArrayBuffer): VaultAccess {
  const parsed = accessSchema.parse(access);
  if (!equalBytes(parsed.vaultSalt, vaultSalt)) {
    throw new Error("Device unlock settings belong to a different vault.");
  }
  return parsed;
}

export function validatePin(pin: string) {
  if (!/^[0-9]{4}$/.test(pin)) throw new Error("Enter exactly 4 digits for your PIN.");
}

export function importVaultKey(raw: ArrayBuffer) {
  if (raw.byteLength !== 32) throw new Error("The device unlock key is damaged.");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function pinKey(pin: string, salt: ArrayBuffer, deviceKey: CryptoKey) {
  validatePin(pin);
  // A device-held, nonextractable secret prevents a copied PIN envelope alone
  // from exposing the vault to a 10,000-candidate offline search.
  const secret = await crypto.subtle.sign("HMAC", deviceKey, new TextEncoder().encode(pin));
  try {
    const material = await crypto.subtle.importKey("raw", secret, "PBKDF2", false, ["deriveKey"]);
    return await crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", iterations: KEY_ITERATIONS, salt },
      material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
    );
  } finally {
    new Uint8Array(secret).fill(0);
  }
}

export async function createPinAccess(rawKey: ArrayBuffer, pin: string): Promise<PinAccess> {
  validatePin(pin);
  const salt = randomSalt();
  const deviceKey = await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"],
  );
  return {
    salt, deviceKey, failedAttempts: 0,
    wrappedKey: await encrypt(await pinKey(pin, salt, deviceKey), rawKey, "vault-pin-key:v1"),
  };
}

export async function unlockPinKey(pin: string, access: PinAccess) {
  const raw = await decrypt(await pinKey(pin, access.salt, access.deviceKey), access.wrappedKey, "vault-pin-key:v1");
  try {
    return await importVaultKey(raw);
  } finally {
    new Uint8Array(raw).fill(0);
  }
}

export async function platformUnlockAvailable() {
  return globalThis.isSecureContext === true &&
    typeof PublicKeyCredential !== "undefined" &&
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function" &&
    !!navigator.credentials &&
    await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
}

function extensions(salt: ArrayBuffer) {
  const value: AuthenticationExtensionsClientInputs & {
    prf: { eval: { first: ArrayBuffer } };
  } = { prf: { eval: { first: salt } } };
  return value;
}

const extensionSchema = z.object({
  prf: z.object({
    enabled: z.boolean().optional(),
    results: z.object({ first: bufferSchema(32) }).optional(),
  }).optional(),
});
const clientDataSchema = z.object({
  type: z.string(),
  challenge: z.string(),
  origin: z.string(),
  crossOrigin: z.boolean().optional(),
});

function base64url(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function verifyAuthenticator(
  response: AuthenticatorResponse,
  authenticatorData: ArrayBuffer,
  challenge: ArrayBuffer,
  type: "webauthn.create" | "webauthn.get",
) {
  const client = clientDataSchema.parse(JSON.parse(new TextDecoder().decode(response.clientDataJSON)));
  if (client.type !== type || client.challenge !== base64url(challenge) ||
    client.origin !== location.origin || client.crossOrigin === true) {
    throw new Error("The device unlock response failed its origin/challenge check.");
  }
  const data = new Uint8Array(authenticatorData);
  const rpHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(location.hostname));
  if (data.length < 37 || !equalBytes(data.slice(0, 32).buffer, rpHash) ||
    (data[32] & 0x05) !== 0x05) {
    throw new Error("Device unlock requires verified user presence for this website.");
  }
}

async function platformWrappingKey(credentialId: ArrayBuffer, salt: ArrayBuffer) {
  const challenge = crypto.getRandomValues(new Uint8Array(32)).buffer;
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge, rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: credentialId, transports: ["internal"] }],
      userVerification: "required", timeout: 60_000, extensions: extensions(salt),
    },
  });
  if (!(credential instanceof PublicKeyCredential) ||
    !(credential.response instanceof AuthenticatorAssertionResponse) ||
    !equalBytes(credential.rawId, credentialId)) {
    throw new Error("The browser did not return the enrolled device credential.");
  }
  await verifyAuthenticator(credential.response, credential.response.authenticatorData, challenge, "webauthn.get");
  const output: unknown = credential.getClientExtensionResults();
  const secret = extensionSchema.parse(output).prf?.results?.first;
  if (!secret) {
    throw new Error("This browser or Windows Hello authenticator does not support encrypted WebAuthn PRF unlock. Use your passphrase or PIN.");
  }
  try {
    const material = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
    return await crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode("ThinkSpace WebAuthn vault key v1") },
      material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
    );
  } finally {
    new Uint8Array(secret).fill(0);
  }
}

async function platformOperation<T>(operation: () => Promise<T>) {
  try {
    if (!await platformUnlockAvailable()) {
      throw new Error("Windows Hello / device unlock is unavailable. Use HTTPS or localhost and a browser with a configured platform authenticator.");
    }
    return await operation();
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name === "NotAllowedError" || error.name === "AbortError") {
        throw new Error("Device unlock was cancelled or timed out. Your vault has not been changed.");
      }
      if (error.name === "NotSupportedError") {
        throw new Error("This browser or authenticator does not support encrypted device unlock. Use your passphrase or PIN.");
      }
      if (error.name === "SecurityError") {
        throw new Error("Device unlock is blocked for this origin. Open ThinkSpace directly over HTTPS or localhost.");
      }
    }
    throw error;
  }
}

export function createPlatformAccess(rawKey: ArrayBuffer): Promise<PlatformAccess> {
  return platformOperation(async () => {
    const salt = randomSalt();
    const challenge = crypto.getRandomValues(new Uint8Array(32)).buffer;
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge, rp: { name: "ThinkSpace", id: location.hostname },
        user: {
          id: crypto.getRandomValues(new Uint8Array(32)).buffer,
          name: `thinkspace-${crypto.randomUUID()}`, displayName: "ThinkSpace local vault",
        },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: {
          authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required",
        },
        attestation: "none", timeout: 60_000, extensions: extensions(salt),
      },
    });
    if (!(credential instanceof PublicKeyCredential) ||
      !(credential.response instanceof AuthenticatorAttestationResponse)) {
      throw new Error("The browser did not create a device credential.");
    }
    await verifyAuthenticator(credential.response, credential.response.getAuthenticatorData(), challenge, "webauthn.create");
    const output: unknown = credential.getClientExtensionResults();
    if (extensionSchema.parse(output).prf?.enabled !== true) {
      throw new Error("This browser or Windows Hello authenticator does not support encrypted WebAuthn PRF unlock. No device unlock was enabled.");
    }
    const credentialId = credential.rawId;
    const key = await platformWrappingKey(credentialId, salt);
    return { credentialId, salt, wrappedKey: await encrypt(key, rawKey, "vault-platform-key:v1") };
  });
}

export function unlockPlatformKey(access: PlatformAccess) {
  return platformOperation(async () => {
    const key = await platformWrappingKey(access.credentialId, access.salt);
    const raw = await decrypt(key, access.wrappedKey, "vault-platform-key:v1");
    try {
      return await importVaultKey(raw);
    } finally {
      new Uint8Array(raw).fill(0);
    }
  });
}
