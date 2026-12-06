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
const { deriveKey, randomSalt, encrypt, decrypt, encodeJson, decodeJson } =
  loadTypescript("lib/vault-crypto.ts");
const passphrase = "a long private passphrase";

async function fixture(t, db = new VaultDatabase(`test-${crypto.randomUUID()}`)) {
  const vault = new LocalVault(db);
  await vault.initialize();
  t.after(async () => {
    if (vault.getSnapshot().status === "unlocked") await vault.lock();
  });
  return { vault, db };
}

test("encryption uses nonextractable keys, random nonces, and authenticated record identity", async () => {
  const key = await deriveKey(passphrase, randomSalt());
  assert.equal(key.extractable, false);
  await assert.rejects(crypto.subtle.exportKey("raw", key));
  const a = await encrypt(key, encodeJson({ title: "secret" }), "document:a");
  const b = await encrypt(key, encodeJson({ title: "secret" }), "document:a");
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(a.ciphertext, b.ciphertext);
  assert.deepEqual(decodeJson(await decrypt(key, a, "document:a")), { title: "secret" });
  await assert.rejects(decrypt(key, a, "document:b"));
  new Uint8Array(a.ciphertext)[0] ^= 1;
  await assert.rejects(decrypt(key, a, "document:a"));
});

test("new vault requires a long passphrase and persists no plaintext notes or key", async (t) => {
  const { vault, db } = await fixture(t);
  assert.equal(vault.getSnapshot().status, "setup");
  await assert.rejects(vault.unlock("short"), /at least 12/);
  assert.equal((await db.read()).metadata, undefined);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Private title" });
  await vault.update({ id, content: "Private body" });
  const stored = await db.read();
  assert.equal(stored.documents.length, 1);
  assert.deepEqual(Object.keys(stored.documents[0]).sort(), ["id", "payload"]);
  assert.ok(stored.documents[0].payload.ciphertext instanceof ArrayBuffer);
  assert.ok(!JSON.stringify(stored).includes("Private"));
  assert.ok(!JSON.stringify(stored).includes(passphrase));
  assert.deepEqual(Object.keys(stored.metadata).sort(), ["check", "iterations", "salt", "version"]);
});

test("locking clears decrypted state and reload requires the correct passphrase", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Persistent note" });
  await vault.update({ id, icon: "test", content: "saved content" });
  await vault.lock();
  assert.deepEqual(vault.getSnapshot().documents, []);
  await assert.rejects(vault.update({ id, title: "forbidden" }), /Unlock/);
  const reopened = (await fixture(t, db)).vault;
  assert.equal(reopened.getSnapshot().status, "locked");
  await assert.rejects(reopened.unlock("wrong passphrase"), /Incorrect passphrase/);
  assert.equal(reopened.getSnapshot().status, "locked");
  await reopened.unlock(passphrase);
  assert.equal(reopened.getSnapshot().documents[0].content, "saved content");
  assert.equal(reopened.getSnapshot().documents[0].icon, "test");
});

test("serialized edits merge fields and lock waits for pending writes", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Initial" });
  const edits = [
    vault.update({ id, title: "Final title" }),
    vault.update({ id, content: "Final content" }),
    vault.update({ id, icon: "icon" }),
  ];
  assert.ok(vault.getSnapshot().pendingWrites > 0);
  await vault.lock();
  await Promise.all(edits);
  await vault.unlock(passphrase);
  assert.equal(vault.getSnapshot().documents[0].title, "Final title");
  assert.equal(vault.getSnapshot().documents[0].content, "Final content");
  assert.equal(vault.getSnapshot().pendingWrites, 0);
});

test("another tab cannot edit a stale unlocked copy of the vault", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const other = (await fixture(t, db)).vault;
  await assert.rejects(other.unlock(passphrase), /another tab/);
  await vault.create({ title: "Latest note" });
  await vault.lock();
  await other.unlock(passphrase);
  assert.equal(other.getSnapshot().documents[0].title, "Latest note");
});

test("archiving and restoring include descendants; permanent deletion removes attachments", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const parent = await vault.create({ title: "Parent" });
  const child = await vault.create({ title: "Child", parentDocument: parent });
  const leaf = await vault.create({ title: "Leaf", parentDocument: child });
  await vault.storeFile(new File(["private bytes"], "private.txt", { type: "text/plain" }), leaf);
  await assert.rejects(vault.remove({ id: parent }), /Trash/);
  await vault.archive({ id: parent });
  assert.ok(vault.getSnapshot().documents.every((document) => document.isArchived));
  await vault.restore({ id: parent });
  assert.ok(vault.getSnapshot().documents.every((document) => !document.isArchived));
  await vault.archive({ id: parent });
  await vault.remove({ id: parent });
  assert.deepEqual(vault.getSnapshot().documents, []);
  assert.equal((await db.read()).documents.length, 0);
  assert.equal((await db.read()).files.length, 0);
});

test("restoring a child of an archived parent moves it to the root", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const parent = await vault.create({ title: "Parent" });
  const child = await vault.create({ title: "Child", parentDocument: parent });
  await vault.archive({ id: parent });
  await vault.restore({ id: child });
  const documents = vault.getSnapshot().documents;
  assert.equal(documents.find((document) => document._id === parent).isArchived, true);
  assert.equal(documents.find((document) => document._id === child).parentDocument, undefined);
});

test("attachments are encrypted at rest, resolve locally, and disappear from memory on lock", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Attachment" });
  const reference = await vault.storeFile(
    new File(["private attachment"], "secret-name.txt", { type: "text/plain" }), id,
  );
  assert.ok(reference.startsWith("local-file:"));
  const stored = await db.read();
  assert.ok(!JSON.stringify(stored.files).includes("secret-name"));
  const [url, sameUrl] = await Promise.all([vault.resolveFile(reference), vault.resolveFile(reference)]);
  assert.equal(url, sameUrl);
  assert.equal(await (await fetch(url)).text(), "private attachment");
  await vault.lock();
  await assert.rejects(fetch(url));
  await assert.rejects(vault.resolveFile(reference), /Unlock/);
  await vault.unlock(passphrase);
  assert.equal(await (await fetch(await vault.resolveFile(reference))).text(), "private attachment");
});

test("cover replacement and removal delete obsolete encrypted files", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Cover" });
  const first = await vault.storeFile(new File(["one"], "one.png", { type: "image/png" }), id);
  await vault.update({ id, coverImage: first });
  const second = await vault.storeFile(new File(["two"], "two.png", { type: "image/png" }), id);
  await vault.update({ id, coverImage: second });
  assert.equal((await db.read()).files.length, 1);
  await assert.rejects(vault.resolveFile(first), /not be found/);
  await vault.removeCoverImage({ id });
  assert.equal((await db.read()).files.length, 0);
});

test("tampered document ciphertext prevents unlock without overwriting stored data", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  await vault.create({ title: "Untouched" });
  await vault.lock();
  const snapshot = await db.read();
  new Uint8Array(snapshot.documents[0].payload.ciphertext)[0] ^= 1;
  await db.write({ documents: snapshot.documents });
  await assert.rejects(vault.unlock(passphrase));
  assert.equal(vault.getSnapshot().status, "locked");
  assert.deepEqual(vault.getSnapshot().documents, []);
  assert.equal((await db.read()).documents.length, 1);
});

test("write failures are visible, never claim success, and can be retried", async (t) => {
  class FailingDatabase extends VaultDatabase {
    fail = false;
    async write(changes) {
      if (this.fail) throw new Error("Storage quota exceeded");
      return super.write(changes);
    }
  }
  const db = new FailingDatabase(`test-${crypto.randomUUID()}`);
  const { vault } = await fixture(t, db);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Saved" });
  db.fail = true;
  await assert.rejects(vault.update({ id, title: "Unsaved" }), /quota/);
  assert.equal(vault.getSnapshot().documents[0].title, "Saved");
  assert.match(vault.getSnapshot().error, /quota/);
  await assert.rejects(vault.lock(), /could not be saved/);
  db.fail = false;
  await vault.update({ id, title: "Retried" });
  assert.equal(vault.getSnapshot().error, undefined);
});

test("encrypted backups restore documents and attachments using the original passphrase", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Backup note" });
  const reference = await vault.storeFile(new File(["backup bytes"], "file.txt"), id);
  await vault.update({ id, content: reference });
  const backup = await vault.exportBackup();
  assert.ok(!backup.includes("Backup note"));
  assert.ok(!backup.includes(passphrase));
  await vault.lock();
  const restored = (await fixture(t)).vault;
  await restored.restoreBackup(backup);
  assert.equal(restored.getSnapshot().status, "locked");
  await assert.rejects(restored.unlock("incorrect passphrase"), /Incorrect passphrase/);
  await restored.unlock(passphrase);
  assert.equal(restored.getSnapshot().documents[0].title, "Backup note");
  assert.equal(await (await fetch(await restored.resolveFile(reference))).text(), "backup bytes");
  await assert.rejects(restored.restoreBackup(backup), /empty vault/);
});

test("malformed backups do not create or replace a vault", async (t) => {
  const { vault, db } = await fixture(t);
  await assert.rejects(vault.restoreBackup('{"format":"wrong"}'));
  assert.equal((await db.read()).metadata, undefined);
  assert.equal(vault.getSnapshot().status, "setup");
});

test("sticky notes are per-page, encrypted, and survive locking and reopening", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Page with stickies" });
  const otherId = await vault.create({ title: "Another page" });
  const stickyId = await vault.addStickyNote({ id, x: 75, y: 90 });
  await Promise.all([
    vault.updateStickyNote({ id, stickyId, text: "Private sticky reminder" }),
    vault.updateStickyNote({ id, stickyId, x: 125, y: 180 }),
    vault.update({ id, content: "Main document text" }),
  ]);
  const snapshot = await db.read();
  assert.ok(!JSON.stringify(snapshot).includes("Private sticky reminder"));
  const material = await deriveKey(passphrase, snapshot.metadata.salt);
  const record = snapshot.documents.find((document) => document.id === id);
  const plaintext = decodeJson(await decrypt(material, record.payload, `document:${id}`));
  assert.deepEqual(plaintext.stickyNotes, [{
    id: stickyId, text: "Private sticky reminder", x: 125, y: 180,
  }]);
  await vault.lock();
  const reopened = (await fixture(t, db)).vault;
  await reopened.unlock(passphrase);
  const page = reopened.getSnapshot().documents.find((document) => document._id === id);
  assert.equal(page.content, "Main document text");
  assert.deepEqual(page.stickyNotes, plaintext.stickyNotes);
  assert.deepEqual(reopened.getSnapshot().documents.find((document) => document._id === otherId).stickyNotes, []);
  await reopened.removeStickyNote({ id, stickyId });
  await reopened.lock();
  await reopened.unlock(passphrase);
  assert.deepEqual(reopened.getSnapshot().documents.find((document) => document._id === id).stickyNotes, []);
});

test("concurrent sticky edits and additions do not overwrite each other", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Concurrent stickies" });
  const [first, second] = await Promise.all([
    vault.addStickyNote({ id }), vault.addStickyNote({ id }),
  ]);
  await Promise.all([
    vault.updateStickyNote({ id, stickyId: first, text: "First" }),
    vault.updateStickyNote({ id, stickyId: second, text: "Second" }),
    vault.updateStickyNote({ id, stickyId: first, x: 40 }),
    vault.update({ id, title: "Updated title" }),
  ]);
  const page = vault.getSnapshot().documents[0];
  assert.equal(page.title, "Updated title");
  assert.equal(page.stickyNotes.length, 2);
  assert.equal(page.stickyNotes[0].text, "First");
  assert.equal(page.stickyNotes[0].x, 40);
  assert.equal(page.stickyNotes[1].text, "Second");
});

test("sticky mutations reject invalid positions, wrong pages, and archived-page edits", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Protected stickies" });
  const otherId = await vault.create({ title: "Other" });
  const stickyId = await vault.addStickyNote({ id });
  for (const x of [-1, NaN, Infinity]) {
    await assert.rejects(vault.updateStickyNote({ id, stickyId, x }));
  }
  await assert.rejects(vault.addStickyNote({ id, y: -20 }));
  await assert.rejects(vault.updateStickyNote({ id: otherId, stickyId, text: "Wrong page" }), /no longer exists/);
  await assert.rejects(vault.removeStickyNote({ id: otherId, stickyId }), /no longer exists/);
  await vault.archive({ id });
  await assert.rejects(vault.addStickyNote({ id }), /Restore this page/);
  await assert.rejects(vault.updateStickyNote({ id, stickyId, text: "Archived" }), /Restore this page/);
  await assert.rejects(vault.removeStickyNote({ id, stickyId }), /Restore this page/);
  await vault.restore({ id });
  assert.equal(vault.getSnapshot().documents.find((document) => document._id === id).stickyNotes.length, 1);
  await vault.removeStickyNote({ id, stickyId });
});

test("legacy encrypted pages without sticky data still open and can add stickies", async (t) => {
  const { vault, db } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Legacy page" });
  await vault.lock();
  const snapshot = await db.read();
  const key = await deriveKey(passphrase, snapshot.metadata.salt);
  const legacy = decodeJson(await decrypt(key, snapshot.documents[0].payload, `document:${id}`));
  delete legacy.stickyNotes;
  delete legacy.links;
  delete legacy.secrets;
  await db.write({ documents: [{
    id, payload: await encrypt(key, encodeJson(legacy), `document:${id}`),
  }] });
  await vault.unlock(passphrase);
  assert.deepEqual(vault.getSnapshot().documents[0].stickyNotes, []);
  assert.deepEqual(vault.getSnapshot().documents[0].links, []);
  assert.deepEqual(vault.getSnapshot().documents[0].secrets, []);
  const stickyId = await vault.addStickyNote({ id });
  assert.equal(vault.getSnapshot().documents[0].stickyNotes[0].id, stickyId);
  assert.equal(vault.getSnapshot().documents[0].title, "Legacy page");
});

test("encrypted backups include sticky text and positions", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Backed up stickies" });
  const stickyId = await vault.addStickyNote({ id, x: 240, y: 100 });
  await vault.updateStickyNote({ id, stickyId, text: "Encrypted backup reminder" });
  const backup = await vault.exportBackup();
  assert.ok(!backup.includes("Encrypted backup reminder"));
  await vault.lock();
  const restored = (await fixture(t)).vault;
  await restored.restoreBackup(backup);
  await restored.unlock(passphrase);
  assert.deepEqual(restored.getSnapshot().documents[0].stickyNotes, [{
    id: stickyId, text: "Encrypted backup reminder", x: 240, y: 100,
  }]);
});

test("page links are validated, isolated, and included in encrypted backups", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "References" });
  const otherId = await vault.create({ title: "Other page" });
  await assert.rejects(vault.addLink({ id, url: "javascript:alert(1)" }), /HTTP or HTTPS/);
  await Promise.all([
    vault.addLink({ id, url: "https://example.com/private", title: "Private reference", color: "rose" }),
    vault.addLink({ id, url: "https://example.org" }),
    vault.update({ id, title: "Reading list" }),
  ]);
  const backup = await vault.exportBackup();
  assert.ok(!backup.includes("https://example.com/private"));
  await vault.lock();

  const restored = (await fixture(t)).vault;
  await restored.restoreBackup(backup);
  await restored.unlock(passphrase);
  const page = () => restored.getSnapshot().documents.find((document) => document._id === id);
  assert.equal(page().title, "Reading list");
  assert.deepEqual(page().links.map(({ url, title, color }) => ({ url, title, color })), [
    { url: "https://example.com/private", title: "Private reference", color: "rose" },
    { url: "https://example.org/", title: "", color: undefined },
  ]);
  assert.deepEqual(restored.getSnapshot().documents.find((document) => document._id === otherId).links, []);
  const linkId = page().links[0].id;
  await restored.toggleLinkColor({ id, linkId, color: "mint" });
  assert.equal(page().links[0].color, "mint");
  await restored.toggleLinkColor({ id, linkId, color: "mint" });
  assert.equal(page().links[0].color, undefined);
  await restored.removeLink({ id, linkId: page().links[0].id });
  assert.equal(page().links.length, 1);
});

test("page secrets survive encrypted backups and preserve their exact value", async (t) => {
  const { vault } = await fixture(t);
  await vault.unlock(passphrase);
  const id = await vault.create({ title: "Credentials page" });
  const otherId = await vault.create({ title: "Unrelated page" });
  const secret = { title: "Example credential", value: "  secret fixture\nwith spacing  ", color: "mint" };
  await vault.addSecret({ id, ...secret });
  const backup = await vault.exportBackup();
  assert.ok(!backup.includes(secret.title));
  assert.ok(!backup.includes("secret fixture"));
  await vault.lock();

  const restored = (await fixture(t)).vault;
  await restored.restoreBackup(backup);
  await restored.unlock(passphrase);
  const page = () => restored.getSnapshot().documents.find((document) => document._id === id);
  const { id: secretId, ...saved } = page().secrets[0];
  assert.deepEqual(saved, secret);
  assert.deepEqual(restored.getSnapshot().documents.find((document) => document._id === otherId).secrets, []);
  await restored.removeSecret({ id, secretId });
  assert.deepEqual(page().secrets, []);
});
