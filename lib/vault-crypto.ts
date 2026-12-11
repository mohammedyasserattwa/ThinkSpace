export const KEY_ITERATIONS = 600_000;

export interface EncryptedValue {
  iv: ArrayBuffer;
  ciphertext: ArrayBuffer;
}

export function randomSalt(): ArrayBuffer {
  return crypto.getRandomValues(new Uint8Array(16)).buffer;
}

export async function deriveKey(passphrase: string, salt: ArrayBuffer, extractable = false) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: KEY_ITERATIONS, salt },
    material,
    { name: "AES-GCM", length: 256 },
    extractable,
    ["encrypt", "decrypt"],
  );
}

export async function encrypt(
  key: CryptoKey,
  data: ArrayBuffer,
  context: string,
): Promise<EncryptedValue> {
  const iv = crypto.getRandomValues(new Uint8Array(12)).buffer;
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(context) },
    key,
    data,
  );
  return { iv, ciphertext };
}

export function decrypt(key: CryptoKey, value: EncryptedValue, context: string) {
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: value.iv,
      additionalData: new TextEncoder().encode(context),
    },
    key,
    value.ciphertext,
  );
}

export function encodeJson(value: unknown): ArrayBuffer {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export function decodeJson(data: ArrayBuffer): unknown {
  return JSON.parse(new TextDecoder().decode(data));
}
