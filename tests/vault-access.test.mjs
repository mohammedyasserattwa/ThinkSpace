import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";
import { loadTypescript } from "./load-typescript.mjs";

const heldLocks = new Set();
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    locks: {
      async request(name, _options, callback) {
        if (heldLocks.has(name)) return callback(null);
        heldLocks.add(name);
        try {
          return await callback({ name });
        } finally {
          heldLocks.delete(name);
        }
      },
    },
  },
});

const { LocalVault } = loadTypescript("lib/local-vault.ts");
const { VaultDatabase } = loadTypescript("lib/vault-db.ts");
const { deriveKey, decrypt, randomSalt } = loadTypescript("lib/vault-crypto.ts");
const {
  PIN_ATTEMPT_LIMIT, REMEMBER_DURATION_MS, validatePin, validateAccess, platformUnlockAvailable,
} = loadTypescript("lib/vault-access.ts");
const passphrase = "a long private passphrase";

async function fixture(t, db = new VaultDatabase(`access-test-${crypto.randomUUID()}`)) {
  const vault = new LocalVault(db);
  await vault.initialize();
  t.after(async () => {
    if (vault.getSnapshot().status === "unlocked") await vault.lock();
  });
  return { vault, db };
}

async function closePage(vault) {
  // Simulate destruction of the page's in-memory state, not an explicit lock.
  await vault.clearSecrets();
  vault.setState({ status: "locked", documents: [] });
}

test("PIN validation requires exactly four ASCII digits and accepts leading zeros", () => {
  for (const pin of ["123", "12345", "12a4", "１２３４", " 123", "123\n", ""]) {
    assert.throws(() => validatePin(pin), /exactly 4/);
  }
  validatePin("0042");
});

test("PIN enrollment requires the current passphrase and stores only an encrypted key and nonextractable device secret", async (t) => {
  const { vault, db } = await fixture(t);
  await assert.rejects(vault.enablePin(passphrase, "0042"), /Unlock/);
  await vault.unlock(passphrase);
  await assert.rejects(vault.enablePin("incorrect passphrase", "0042"), /Incorrect passphrase/);
  assert.equal((await db.read()).access, undefined);
  assert.equal(vault.getSnapshot().error, undefined);
  await vault.enablePin(passphrase, "0042");
  const snapshot = await db.read();
  assert.equal(snapshot.access.pin.deviceKey.extractable, false);
  await assert.rejects(crypto.subtle.exportKey("raw", snapshot.access.pin.deviceKey));
  assert.equal(snapshot.access.pin.wrappedKey.ciphertext.byteLength, 48);
  assert.equal(snapshot.access.pin.failedAttempts, 0);
  assert.ok(!JSON.stringify(snapshot.access).includes(passphrase));
  assert.ok(!JSON.stringify(snapshot.access).includes("0042"));
  const ordinaryPinKey = await deriveKey("0042", snapshot.access.pin.salt);
  await assert.rejects(decrypt(ordinaryPinKey, snapshot.access.pin.wrappedKey, "vault-pin-key:v1"));
  await vault.lock();
  await vault.unlockWithPin("0042");
  assert.equal(vault.getSnapshot().status, "unlocked");
});

test("PIN access preserves legacy vault ciphertext, documents and attachments", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Existing private note" });
  const reference = await vault.storeFile(new File(["secret attachment"], "private.txt"), id);
  const original = await db.read();
  await vault.enablePin(passphrase, "0042");
  const enrolled = await db.read();
  assert.deepEqual(enrolled.metadata, original.metadata);
  assert.deepEqual(enrolled.documents, original.documents);
  assert.deepEqual(enrolled.files, original.files);
  await vault.lock();
  await vault.unlockWithPin("0042");
  assert.equal(vault.getSnapshot().documents[0].title, "Existing private note");
  assert.equal(await (await fetch(await vault.resolveFile(reference))).text(), "secret attachment");
  await vault.lock();
  await vault.unlock(passphrase);
  assert.equal(vault.getSnapshot().documents[0]._id, id);
});

test("five wrong PIN attempts persist across reloads, disable even the correct PIN, and require passphrase re-enrollment", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.enablePin(passphrase, "1234");
  await vault.lock();
  for (let attempt = 1; attempt <= PIN_ATTEMPT_LIMIT; attempt++) {
    const reopened = (await fixture(t, db)).vault;
    await assert.rejects(reopened.unlockWithPin("0000"), /Incorrect PIN|now disabled/);
    assert.equal((await db.read()).access.pin.failedAttempts, attempt);
    assert.equal(reopened.getSnapshot().access.pinAttemptsRemaining, PIN_ATTEMPT_LIMIT - attempt);
    assert.equal(reopened.getSnapshot().status, "locked");
    assert.deepEqual(reopened.getSnapshot().documents, []);
  }
  const reopened = (await fixture(t, db)).vault;
  await assert.rejects(reopened.unlockWithPin("1234"), /PIN access is disabled/);
  await reopened.unlock(passphrase);
  assert.equal(reopened.getSnapshot().access.pinAttemptsRemaining, 0);
  await assert.rejects(reopened.enablePin("incorrect passphrase", "9876"), /Incorrect passphrase/);
  await reopened.enablePin(passphrase, "9876");
  assert.equal((await db.read()).access.pin.failedAttempts, 0);
  await reopened.lock();
  await assert.rejects(reopened.unlockWithPin("1234"), /Incorrect PIN/);
  await reopened.unlockWithPin("9876");
  assert.equal((await db.read()).access.pin.failedAttempts, 0);
});

test("invalid PIN input consumes no attempts, concurrent opens cannot bypass the counter, and failed opens release the lock", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.enablePin(passphrase, "1234");
  await vault.lock();
  await assert.rejects(vault.unlockWithPin("123"), /exactly 4/);
  assert.equal((await db.read()).access.pin.failedAttempts, 0);
  const attempts = await Promise.allSettled([vault.unlockWithPin("0000"), vault.unlockWithPin("0000")]);
  assert.ok(attempts.every((result) => result.status === "rejected"));
  assert.equal((await db.read()).access.pin.failedAttempts, 1);
  await vault.unlockWithPin("1234");
  const other = (await fixture(t, db)).vault;
  await assert.rejects(other.unlockWithPin("0000"), /another tab/);
  assert.equal((await db.read()).access.pin.failedAttempts, 0);
});

test("remember me is opt-in, lasts exactly 30 days, resumes after reopening, and explicit lock revokes it", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  assert.equal((await db.read()).access, undefined);
  await vault.lock();
  const before = Date.now();
  await vault.unlock(passphrase, true);
  const after = Date.now();
  const access = (await db.read()).access;
  assert.equal(REMEMBER_DURATION_MS, 30 * 24 * 60 * 60 * 1000);
  assert.ok(access.remembered.expiresAt >= before + REMEMBER_DURATION_MS);
  assert.ok(access.remembered.expiresAt <= after + REMEMBER_DURATION_MS);
  assert.equal(access.remembered.key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey("raw", access.remembered.key));
  await vault.create({ title: "Remembered note" });
  await closePage(vault);
  const reopened = (await fixture(t, db)).vault;
  assert.equal(reopened.getSnapshot().status, "unlocked");
  assert.equal(reopened.getSnapshot().documents[0].title, "Remembered note");
  await reopened.lock();
  assert.equal((await db.read()).access.remembered, undefined);
  const locked = (await fixture(t, db)).vault;
  assert.equal(locked.getSnapshot().status, "locked");
});

test("expired remembered access never opens the vault and removes its stored key at the exact boundary", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase, true);
  await closePage(vault);
  const snapshot = await db.read();
  const expiresAt = 1_800_000_000_000;
  snapshot.access.remembered.expiresAt = expiresAt;
  await db.write({ access: snapshot.access });
  const originalNow = Date.now;
  Date.now = () => expiresAt;
  t.after(() => { Date.now = originalNow; });
  const reopened = (await fixture(t, db)).vault;
  assert.equal(reopened.getSnapshot().status, "locked");
  assert.deepEqual(reopened.getSnapshot().documents, []);
  assert.equal((await db.read()).access.remembered, undefined);
  assert.equal(reopened.getSnapshot().access.rememberedUntil, undefined);
  await reopened.unlock(passphrase);
});

test("remembering a PIN unlock works, forgetting remembered access preserves PIN, and unchecked unlock revokes previous consent", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.enablePin(passphrase, "1234");
  await vault.lock();
  await vault.unlockWithPin("1234", true);
  assert.ok((await db.read()).access.remembered);
  await vault.forgetRememberedAccess();
  assert.equal((await db.read()).access.remembered, undefined);
  assert.ok((await db.read()).access.pin);
  await vault.lock();
  await vault.unlock(passphrase, true);
  await closePage(vault);
  // A manual unlock can occur before initialization's automatic resume.
  const manual = new LocalVault(db);
  t.after(async () => { if (manual.getSnapshot().status === "unlocked") await manual.lock(); });
  await manual.unlock(passphrase, false);
  assert.equal((await db.read()).access.remembered, undefined);
  assert.ok((await db.read()).access.pin);
});

test("device access never enters backups or restores, including injected backup access properties", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase, true);
  await vault.enablePin(passphrase, "1234");
  const id = await vault.create({ title: "Backup secret" });
  const backup = JSON.parse(await vault.exportBackup());
  assert.deepEqual(Object.keys(backup).sort(), ["documents", "files", "format", "metadata", "version"]);
  assert.ok(!JSON.stringify(backup).includes("deviceKey"));
  backup.access = { version: 1, remembered: { key: "injected", expiresAt: Number.MAX_SAFE_INTEGER } };
  await vault.lock();
  const { vault: restored, db } = await fixture(t);
  await restored.restoreBackup(JSON.stringify(backup));
  assert.equal((await db.read()).access, undefined);
  await restored.unlock(passphrase);
  assert.equal(restored.getSnapshot().documents[0]._id, id);
});

test("removing device access requires the passphrase and never changes encrypted notes", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase, true);
  await vault.enablePin(passphrase, "1234");
  const id = await vault.create({ title: "Keep this note" });
  await assert.rejects(vault.disableAccess("wrong passphrase", "all"), /Incorrect passphrase/);
  assert.ok((await db.read()).access.pin);
  await vault.disableAccess(passphrase, "pin");
  assert.equal((await db.read()).access.pin, undefined);
  assert.ok((await db.read()).access.remembered);
  await vault.disableAccess(passphrase, "all");
  assert.equal((await db.read()).access, undefined);
  assert.equal(vault.getSnapshot().documents[0]._id, id);
  await vault.lock();
  await assert.rejects(vault.unlockWithPin("1234"), /not been enabled/);
  await vault.unlock(passphrase);
});

test("damaged or transplanted device access cannot bypass the passphrase or lock out passphrase recovery", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.enablePin(passphrase, "1234");
  await vault.lock();
  const snapshot = await db.read();
  assert.throws(() => validateAccess(snapshot.access, randomSalt()), /different vault/);
  snapshot.access.pin.failedAttempts = -1;
  await db.write({ access: snapshot.access });
  const reopened = (await fixture(t, db)).vault;
  assert.equal(reopened.getSnapshot().status, "locked");
  assert.match(reopened.getSnapshot().accessError, /damaged/);
  await assert.rejects(reopened.unlockWithPin("1234"));
  await reopened.unlock(passphrase);
  await reopened.disableAccess(passphrase, "all");
  assert.equal(reopened.getSnapshot().accessError, undefined);
  assert.equal((await db.read()).access, undefined);
});

test("remembered unlock validates the vault key and respects another tab's exclusive lock", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase, true);
  const other = (await fixture(t, db)).vault;
  assert.equal(other.getSnapshot().status, "locked");
  assert.match(other.getSnapshot().accessError, /another tab/);
  await closePage(vault);
  const snapshot = await db.read();
  snapshot.access.remembered.key = await deriveKey("wrong key material", randomSalt());
  await db.write({ access: snapshot.access });
  const invalid = (await fixture(t, db)).vault;
  assert.equal(invalid.getSnapshot().status, "locked");
  assert.deepEqual(invalid.getSnapshot().documents, []);
  assert.match(invalid.getSnapshot().accessError, /Remembered unlock failed/);
  await invalid.unlock(passphrase);
  assert.equal((await db.read()).access.remembered, undefined);
});

test("a malformed remembered credential does not lock out recovery with the original passphrase", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase, true);
  await vault.enablePin(passphrase, "1234");
  await closePage(vault);
  const snapshot = await db.read();
  snapshot.access.remembered.key = "not a CryptoKey";
  await db.write({ access: snapshot.access });
  const reopened = (await fixture(t, db)).vault;
  assert.equal(reopened.getSnapshot().status, "locked");
  assert.match(reopened.getSnapshot().accessError, /damaged/);
  await reopened.unlock(passphrase);
  assert.equal(reopened.getSnapshot().status, "unlocked");
  assert.equal((await db.read()).access.remembered, undefined);
  assert.ok((await db.read()).access.pin);
  assert.equal(reopened.getSnapshot().accessError, undefined);
});

test("access-setting operations never hide an existing document save failure", async (t) => {
  class FailingDatabase extends VaultDatabase {
    failDocuments = false;
    async write(changes) {
      if (this.failDocuments && changes.documents) throw new Error("Note quota failure");
      return super.write(changes);
    }
  }
  const db = new FailingDatabase(`failed-note-${crypto.randomUUID()}`);
  const { vault } = await fixture(t, db);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Unsaved edit" });
  db.failDocuments = true;
  await assert.rejects(vault.update({ id, title: "Retry this" }), /quota failure/);
  await vault.enablePin(passphrase, "1234");
  assert.match(vault.getSnapshot().error, /Note quota failure/);
  await assert.rejects(vault.lock(), /could not be saved/);
  db.failDocuments = false;
  await vault.update({ id, title: "Retried edit" });
});

test("access storage failures are explicit and never report remembered unlock or revocation as successful", async (t) => {
  class FailingDatabase extends VaultDatabase {
    failAccess = false;
    async write(changes) {
      if (this.failAccess && "access" in changes) throw new Error("Device access quota failure");
      return super.write(changes);
    }
  }
  const db = new FailingDatabase(`failing-access-${crypto.randomUUID()}`);
  const { vault } = await fixture(t, db);
  await vault.unlock(passphrase);
  await vault.lock();
  db.failAccess = true;
  await assert.rejects(vault.unlock(passphrase, true), /quota failure/);
  assert.equal(vault.getSnapshot().status, "locked");
  assert.deepEqual(vault.getSnapshot().documents, []);
  db.failAccess = false;
  await vault.unlock(passphrase, true);
  db.failAccess = true;
  await assert.rejects(vault.lock(), /quota failure/);
  assert.equal(vault.getSnapshot().status, "unlocked");
  await assert.rejects(vault.forgetRememberedAccess(), /quota failure/);
  assert.equal(vault.getSnapshot().error, undefined);
  db.failAccess = false;
  await vault.lock();
});

function mockPlatform(t, behavior = {}) {
  const originals = new Map();
  const define = (name, value) => {
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, value });
  };
  const credentialId = crypto.getRandomValues(new Uint8Array(32)).buffer;
  const prfSecret = crypto.getRandomValues(new Uint8Array(32)).buffer;
  const created = [];
  const requested = [];
  const challenges = [];
  const base64url = (buffer) => Buffer.from(buffer).toString("base64url");
  const clientData = (type, challenge) => new TextEncoder().encode(JSON.stringify({
    type, challenge: behavior.wrongChallenge ? "wrong" : base64url(challenge),
    origin: behavior.wrongOrigin ? "https://evil.example" : "https://thinkspace.example",
    crossOrigin: behavior.crossOrigin ?? false,
  })).buffer;
  const authenticatorData = async () => {
    const data = new Uint8Array(37);
    data.set(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
      behavior.wrongRp ? "evil.example" : "thinkspace.example",
    ))));
    data[32] = behavior.noVerification ? 0x01 : 0x05;
    return data.buffer;
  };
  class AttestationResponse {
    constructor(data, challenge) {
      this.data = data;
      this.clientDataJSON = clientData("webauthn.create", challenge);
    }
    getAuthenticatorData() { return this.data; }
  }
  class AssertionResponse {
    constructor(data, challenge) {
      this.authenticatorData = data;
      this.clientDataJSON = clientData("webauthn.get", challenge);
    }
  }
  class Credential {
    static async isUserVerifyingPlatformAuthenticatorAvailable() {
      return behavior.available !== false;
    }
    constructor(response, creation) {
      this.response = response;
      this.rawId = behavior.wrongCredential && !creation ? randomSalt() : credentialId;
      this.creation = creation;
    }
    getClientExtensionResults() {
      return this.creation
        ? { prf: { enabled: behavior.noPrf !== true } }
        : behavior.noPrfResult ? {} : { prf: { results: { first: prfSecret.slice(0) } } };
    }
  }
  define("PublicKeyCredential", Credential);
  define("AuthenticatorAttestationResponse", AttestationResponse);
  define("AuthenticatorAssertionResponse", AssertionResponse);
  define("isSecureContext", true);
  define("location", { origin: "https://thinkspace.example", hostname: "thinkspace.example" });
  const previousCredentials = navigator.credentials;
  navigator.credentials = {
    async create(options) {
      created.push(options.publicKey);
      if (behavior.cancel) throw new DOMException("User cancelled", "NotAllowedError");
      challenges.push(options.publicKey.challenge);
      return new Credential(new AttestationResponse(await authenticatorData(), options.publicKey.challenge), true);
    },
    async get(options) {
      requested.push(options.publicKey);
      if (behavior.cancelGet) throw new DOMException("User cancelled", "NotAllowedError");
      challenges.push(options.publicKey.challenge);
      return new Credential(new AssertionResponse(await authenticatorData(), options.publicKey.challenge), false);
    },
  };
  t.after(() => {
    navigator.credentials = previousCredentials;
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  return { created, requested, challenges, prfSecret, behavior };
}

test("platform unlock is unavailable without browser support", async () => {
  assert.equal(await platformUnlockAvailable(), false);
});

test("WebAuthn PRF enrollment and unlock require user verification, fresh challenges, and preserve PIN and backup isolation", async (t) => {
  const mock = mockPlatform(t);
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Platform protected" });
  await vault.enablePin(passphrase, "1234");
  await vault.enablePlatform(passphrase);
  assert.equal(mock.created[0].authenticatorSelection.authenticatorAttachment, "platform");
  assert.equal(mock.created[0].authenticatorSelection.userVerification, "required");
  assert.equal(mock.created[0].attestation, "none");
  assert.equal(mock.requested[0].userVerification, "required");
  assert.equal(mock.requested[0].rpId, "thinkspace.example");
  const access = (await db.read()).access;
  assert.deepEqual(Object.keys(access.platform).sort(), ["credentialId", "salt", "wrappedKey"]);
  assert.equal(access.platform.wrappedKey.ciphertext.byteLength, 48);
  assert.ok(access.pin);
  assert.ok(!JSON.stringify(JSON.parse(await vault.exportBackup())).includes("credentialId"));
  await vault.lock();
  await vault.unlockWithPlatform(true);
  assert.equal(vault.getSnapshot().documents[0]._id, id);
  assert.ok((await db.read()).access.remembered);
  assert.notDeepEqual(mock.challenges[0], mock.challenges[1]);
  assert.notDeepEqual(mock.challenges[1], mock.challenges[2]);
  await vault.disableAccess(passphrase, "platform");
  assert.equal((await db.read()).access.platform, undefined);
  assert.ok((await db.read()).access.pin);
});

test("missing PRF, cancellation, unavailable hardware, and invalid WebAuthn responses never enable device unlock", async (t) => {
  for (const [behavior, expected] of [
    [{ noPrf: true }, /does not support/],
    [{ noPrfResult: true }, /does not support/],
    [{ cancel: true }, /cancelled/],
    [{ cancelGet: true }, /cancelled/],
    [{ available: false }, /unavailable/],
    [{ wrongOrigin: true }, /origin\/challenge/],
    [{ wrongChallenge: true }, /origin\/challenge/],
    [{ crossOrigin: true }, /origin\/challenge/],
    [{ wrongRp: true }, /verified user presence/],
    [{ noVerification: true }, /verified user presence/],
    [{ wrongCredential: true }, /enrolled device credential/],
  ]) {
    await t.test(JSON.stringify(behavior), async (t) => {
      mockPlatform(t, behavior);
      const { vault, db } = await fixture(t);
      await vault.unlock(passphrase);
      await assert.rejects(vault.enablePlatform(passphrase), expected);
      assert.equal((await db.read()).access, undefined);
      assert.equal(vault.getSnapshot().error, undefined);
      assert.equal(vault.getSnapshot().status, "unlocked");
    });
  }
});

test("a failed platform unlock cannot fall back to a stored clear key and leaves passphrase/PIN access usable", async (t) => {
  const mock = mockPlatform(t);
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.enablePin(passphrase, "1234");
  await vault.enablePlatform(passphrase);
  await vault.lock();
  mock.behavior.noPrfResult = true;
  await assert.rejects(vault.unlockWithPlatform(true), /does not support/);
  assert.equal(vault.getSnapshot().status, "locked");
  assert.equal((await db.read()).access.remembered, undefined);
  mock.behavior.noPrfResult = false;
  new Uint8Array(mock.prfSecret)[0] ^= 1;
  await assert.rejects(vault.unlockWithPlatform());
  assert.equal(vault.getSnapshot().status, "locked");
  await vault.unlockWithPin("1234");
  await vault.lock();
  await vault.unlock(passphrase);
});
