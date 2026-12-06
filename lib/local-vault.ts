import { z } from "zod";
import {
  decodeJson, decrypt, deriveKey, encodeJson, encrypt, KEY_ITERATIONS, randomSalt,
} from "./vault-crypto";
import { VaultDatabase, type EncryptedFile, type VaultMetadata } from "./vault-db";
import { stickyNoteSchema, type StickyNoteData } from "./sticky-notes";
import { linkColorSchema, spaceLinkSchema, type LinkColor } from "./space-links";

const spaceSecretSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  value: z.string().min(1).max(16384),
  color: linkColorSchema.optional(),
});

export type SpaceSecret = z.infer<typeof spaceSecretSchema>;

const documentSchema = z.object({
  _id: z.string().uuid(),
  _creationTime: z.number(),
  title: z.string(),
  parentDocument: z.string().uuid().optional(),
  content: z.string().optional(),
  coverImage: z.string().optional(),
  icon: z.string().optional(),
  isArchived: z.boolean(),
  stickyNotes: z.array(stickyNoteSchema).default([]),
  links: z.array(spaceLinkSchema).default([]),
  secrets: z.array(spaceSecretSchema).default([]),
});

export type LocalDocument = z.infer<typeof documentSchema>;
export type DocumentId = string;
type DocumentPatch = Partial<Pick<LocalDocument, "title" | "content" | "coverImage" | "icon">>;

export interface VaultState {
  status: "loading" | "setup" | "locked" | "unlocked" | "error";
  documents: LocalDocument[];
  pendingWrites: number;
  error?: string;
}

export const INITIAL_VAULT_STATE: VaultState = {
  status: "loading", documents: [], pendingWrites: 0,
};

const CHECK_VALUE = "ThinkSpace encrypted vault v1";
const FILE_PREFIX = "local-file:";
const encryptedSchema = z.object({
  iv: z.instanceof(ArrayBuffer).refine((value) => value.byteLength === 12),
  ciphertext: z.instanceof(ArrayBuffer).refine((value) => value.byteLength >= 16),
});
const metadataSchema = z.object({
  version: z.literal(1),
  iterations: z.literal(KEY_ITERATIONS),
  salt: z.instanceof(ArrayBuffer).refine((value) => value.byteLength === 16),
  check: encryptedSchema,
});
const backupSchema = z.object({
  format: z.literal("thinkspace-vault"),
  version: z.literal(1),
  metadata: metadataSchema,
  documents: z.array(z.object({ id: z.string().uuid(), payload: encryptedSchema })),
  files: z.array(z.object({
    id: z.string().uuid(), documentId: z.string().uuid(), payload: encryptedSchema,
  })),
});

function message(error: unknown) {
  return error instanceof Error ? error.message : "The local vault operation failed.";
}

export class LocalVault {
  private state = INITIAL_VAULT_STATE;
  private listeners = new Set<() => void>();
  private key?: CryptoKey;
  private files: EncryptedFile[] = [];
  private urls = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();
  private releaseLock?: () => void;
  private lockTask?: Promise<void>;
  private locking = false;
  private initialization?: Promise<void>;

  constructor(private readonly db = new VaultDatabase()) {}

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private setState(patch: Partial<VaultState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  initialize = () => {
    this.initialization ??= this.load();
    return this.initialization;
  };

  private async load() {
    try {
      if (!globalThis.crypto?.subtle || !globalThis.indexedDB || !navigator.locks) {
        throw new Error("This browser cannot open an encrypted vault. Use a current browser over HTTPS or localhost with local storage enabled.");
      }
      const { metadata } = await this.db.read();
      this.setState({ status: metadata ? "locked" : "setup" });
    } catch (error) {
      this.setState({ status: "error", error: message(error) });
      throw error;
    }
  }

  private async acquireLock() {
    await new Promise<void>((resolve, reject) => {
      this.lockTask = navigator.locks.request("thinkspace-vault", { ifAvailable: true }, async (lock) => {
        if (!lock) {
          reject(new Error("Your vault is unlocked in another tab. Lock it there before opening it here."));
          return;
        }
        await new Promise<void>((release) => {
          this.releaseLock = release;
          resolve();
        });
      }).catch(reject);
    });
  }

  unlock = async (passphrase: string) => {
    if (this.key) throw new Error("The vault is already unlocked.");
    await this.acquireLock();
    try {
      const snapshot = await this.db.read();
      let metadata = snapshot.metadata;
      if (!metadata) {
        if (passphrase.length < 12) throw new Error("Use a passphrase with at least 12 characters.");
        const salt = randomSalt();
        const key = await deriveKey(passphrase, salt);
        metadata = {
          version: 1,
          iterations: KEY_ITERATIONS,
          salt,
          check: await encrypt(key, encodeJson(CHECK_VALUE), "vault-check"),
        };
        await this.db.write({ metadata });
        this.key = key;
      } else {
        this.validateMetadata(metadata);
        const key = await deriveKey(passphrase, metadata.salt);
        try {
          if (decodeJson(await decrypt(key, metadata.check, "vault-check")) !== CHECK_VALUE) {
            throw new Error("Invalid vault verifier.");
          }
        } catch {
          throw new Error("Incorrect passphrase or damaged vault. Your stored data has not been changed.");
        }
        this.key = key;
      }

      const documents = await Promise.all(snapshot.documents.map(async (record) => {
        const document = documentSchema.parse(
          decodeJson(await decrypt(this.requireKey(), record.payload, `document:${record.id}`)),
        );
        if (document._id !== record.id) throw new Error("A local document failed its integrity check.");
        return document;
      }));
      this.files = snapshot.files;
      this.locking = false;
      this.setState({ status: "unlocked", documents, error: undefined });
    } catch (error) {
      await this.clearSecrets();
      throw error;
    }
  };

  private validateMetadata(metadata: VaultMetadata) {
    if (
      metadata.version !== 1 || metadata.iterations !== KEY_ITERATIONS ||
      !(metadata.salt instanceof ArrayBuffer) || metadata.salt.byteLength !== 16
    ) {
      throw new Error("This vault format is unsupported or damaged. Stored data has not been changed.");
    }
  }

  private requireKey() {
    if (!this.key) throw new Error("Unlock the local vault first.");
    return this.key;
  }

  private async clearSecrets() {
    this.key = undefined;
    this.files = [];
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    this.releaseLock?.();
    this.releaseLock = undefined;
    await this.lockTask;
    this.lockTask = undefined;
  }

  lock = async () => {
    this.locking = true;
    await this.queue;
    if (this.state.error) {
      this.locking = false;
      throw new Error("Some changes could not be saved. Keep this window open and retry the failed edit before locking.");
    }
    await this.clearSecrets();
    this.setState({ status: "locked", documents: [] });
  };

  private mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (this.locking || this.state.status !== "unlocked") {
      return Promise.reject(new Error("Unlock the vault before making changes."));
    }
    this.setState({ pendingWrites: this.state.pendingWrites + 1 });
    const result = this.queue.then(operation);
    this.queue = result.then(
      () => { this.setState({ pendingWrites: this.state.pendingWrites - 1, error: undefined }); },
      (error: unknown) => {
        this.setState({ pendingWrites: this.state.pendingWrites - 1, error: message(error) });
      },
    );
    return result;
  }

  private find(id: string) {
    const document = this.state.documents.find((document) => document._id === id);
    if (!document) throw new Error("This document no longer exists.");
    return document;
  }

  private async save(documents: LocalDocument[], deletedFiles: string[] = []) {
    const records = await Promise.all(documents.map(async (document) => ({
      id: document._id,
      payload: await encrypt(this.requireKey(), encodeJson(document), `document:${document._id}`),
    })));
    await this.db.write({ documents: records, deletedFiles });
    const changed = new Map(documents.map((document) => [document._id, document]));
    const existing = new Set(this.state.documents.map((document) => document._id));
    this.setState({
      documents: [
        ...this.state.documents.map((document) => changed.get(document._id) ?? document),
        ...documents.filter((document) => !existing.has(document._id)),
      ],
    });
    this.discardFiles(deletedFiles);
  }

  create = (args: { title: string; parentDocument?: string }) => this.mutate(async () => {
    if (args.parentDocument && this.find(args.parentDocument).isArchived) {
      throw new Error("Restore the parent page before adding a child page.");
    }
    const document: LocalDocument = {
      _id: crypto.randomUUID(), _creationTime: Date.now(),
      title: args.title, parentDocument: args.parentDocument, isArchived: false,
      stickyNotes: [],
      links: [],
      secrets: [],
    };
    await this.save([document]);
    return document._id;
  });

  update = ({ id, ...patch }: DocumentPatch & { id: string }) => this.mutate(async () => {
    const previous = this.find(id);
    const document = documentSchema.parse({ ...previous, ...patch });
    const deletedFiles = "coverImage" in patch && previous.coverImage !== patch.coverImage
      ? this.coverFileIds(previous) : [];
    await this.save([document], deletedFiles);
  });

  removeIcon = ({ id }: { id: string }) => this.update({ id, icon: undefined });
  removeCoverImage = ({ id }: { id: string }) => this.update({ id, coverImage: undefined });

  private editableStickyDocument(id: string) {
    const document = this.find(id);
    if (document.isArchived) throw new Error("Restore this page before changing its sticky notes.");
    return document;
  }

  addStickyNote = ({ id, x = 16, y = 16 }: { id: string; x?: number; y?: number }) =>
    this.mutate(async () => {
      const document = this.editableStickyDocument(id);
      const sticky = stickyNoteSchema.parse({ id: crypto.randomUUID(), text: "", x, y });
      await this.save([{ ...document, stickyNotes: [...document.stickyNotes, sticky] }]);
      return sticky.id;
    });

  updateStickyNote = ({
    id, stickyId, ...patch
  }: { id: string; stickyId: string } & Partial<Omit<StickyNoteData, "id">>) =>
    this.mutate(async () => {
      const document = this.editableStickyDocument(id);
      const existing = document.stickyNotes.find((sticky) => sticky.id === stickyId);
      if (!existing) throw new Error("This sticky note no longer exists on this page.");
      const updated = stickyNoteSchema.parse({ ...existing, ...patch });
      await this.save([{
        ...document,
        stickyNotes: document.stickyNotes.map((sticky) => sticky.id === stickyId ? updated : sticky),
      }]);
    });

  removeStickyNote = ({ id, stickyId }: { id: string; stickyId: string }) =>
    this.mutate(async () => {
      const document = this.editableStickyDocument(id);
      if (!document.stickyNotes.some((sticky) => sticky.id === stickyId)) {
        throw new Error("This sticky note no longer exists on this page.");
      }
      await this.save([{
        ...document, stickyNotes: document.stickyNotes.filter((sticky) => sticky.id !== stickyId),
      }]);
    });

  addLink = async ({ id, url, title = "", color }: {
    id: string; url: string; title?: string; color?: LinkColor;
  }) => {
    const result = spaceLinkSchema.safeParse({ id: crypto.randomUUID(), url, title, color });
    if (!result.success) throw new Error(result.error.issues[0].message);
    await this.mutate(async () => {
      const document = this.find(id);
      if (document.isArchived) throw new Error("Restore this page before changing its links.");
      await this.save([{ ...document, links: [...document.links, result.data] }]);
    });
  };

  toggleLinkColor = async ({ id, linkId, color }: { id: string; linkId: string; color: LinkColor }) => {
    const selected = linkColorSchema.parse(color);
    await this.mutate(async () => {
      const document = this.find(id);
      if (document.isArchived) throw new Error("Restore this page before changing its links.");
      const index = document.links.findIndex((link) => link.id === linkId);
      if (index === -1) return;
      const links = [...document.links];
      const link = links[index];
      links[index] = { ...link, color: link.color === selected ? undefined : selected };
      await this.save([{ ...document, links }]);
    });
  };

  removeLink = ({ id, linkId }: { id: string; linkId: string }) =>
    this.mutate(async () => {
      const document = this.find(id);
      if (document.isArchived) throw new Error("Restore this page before changing its links.");
      const links = document.links.filter((link) => link.id !== linkId);
      if (links.length !== document.links.length) await this.save([{ ...document, links }]);
    });

  addSecret = async ({ id, title, value, color }: {
    id: string; title: string; value: string; color?: LinkColor;
  }) => {
    const result = spaceSecretSchema.safeParse({ id: crypto.randomUUID(), title, value, color });
    if (!result.success) throw new Error("Enter a title and secret within the field limits.");
    await this.mutate(async () => {
      const document = this.find(id);
      if (document.isArchived) throw new Error("Restore this page before changing its secrets.");
      await this.save([{ ...document, secrets: [...document.secrets, result.data] }]);
    });
  };

  removeSecret = ({ id, secretId }: { id: string; secretId: string }) =>
    this.mutate(async () => {
      const document = this.find(id);
      if (document.isArchived) throw new Error("Restore this page before changing its secrets.");
      const secrets = document.secrets.filter((secret) => secret.id !== secretId);
      if (secrets.length !== document.secrets.length) await this.save([{ ...document, secrets }]);
    });

  private descendants(id: string) {
    this.find(id);
    const ids = new Set([id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const document of this.state.documents) {
        if (document.parentDocument && ids.has(document.parentDocument) && !ids.has(document._id)) {
          ids.add(document._id);
          changed = true;
        }
      }
    }
    return ids;
  }

  archive = ({ id }: { id: string }) => this.mutate(async () => {
    const ids = this.descendants(id);
    await this.save(this.state.documents.filter((document) => ids.has(document._id))
      .map((document) => ({ ...document, isArchived: true })));
  });

  restore = ({ id }: { id: string }) => this.mutate(async () => {
    const ids = this.descendants(id);
    const root = this.find(id);
    const parent = this.state.documents.find((document) => document._id === root.parentDocument);
    await this.save(this.state.documents.filter((document) => ids.has(document._id))
      .map((document) => ({
        ...document,
        isArchived: false,
        parentDocument: document._id === id && (!parent || parent.isArchived)
          ? undefined : document.parentDocument,
      })));
  });

  remove = ({ id }: { id: string }) => this.mutate(async () => {
    if (!this.find(id).isArchived) throw new Error("Move this document to Trash before deleting it permanently.");
    const ids = this.descendants(id);
    const deletedFiles = this.files.filter((file) => ids.has(file.documentId)).map((file) => file.id);
    await this.db.write({ deletedDocuments: [...ids], deletedFiles });
    this.setState({ documents: this.state.documents.filter((document) => !ids.has(document._id)) });
    this.discardFiles(deletedFiles);
  });

  private coverFileIds(document: LocalDocument) {
    return document.coverImage?.startsWith(FILE_PREFIX)
      ? [document.coverImage.slice(FILE_PREFIX.length)] : [];
  }

  private discardFiles(ids: string[]) {
    this.files = this.files.filter((file) => !ids.includes(file.id));
    for (const id of ids) {
      const url = this.urls.get(id);
      if (url) URL.revokeObjectURL(url);
      this.urls.delete(id);
    }
  }

  storeFile = (file: File, documentId: string) => this.mutate(async () => {
    this.find(documentId);
    const id = crypto.randomUUID();
    const bytes = await new Blob([
      JSON.stringify({ name: file.name, type: file.type }) + "\n", file,
    ]).arrayBuffer();
    const record = {
      id, documentId,
      payload: await encrypt(this.requireKey(), bytes, `file:${id}:${documentId}`),
    };
    await this.db.write({ files: [record] });
    this.files.push(record);
    return `${FILE_PREFIX}${id}`;
  });

  resolveFile = async (reference: string) => {
    const key = this.requireKey();
    if (!reference.startsWith(FILE_PREFIX)) return reference;
    const id = reference.slice(FILE_PREFIX.length);
    const cached = this.urls.get(id);
    if (cached) return cached;
    const record = this.files.find((file) => file.id === id);
    if (!record) throw new Error("This local attachment could not be found.");
    const bytes = new Uint8Array(await decrypt(key, record.payload, `file:${id}:${record.documentId}`));
    if (this.key !== key) throw new Error("The vault was locked while opening the attachment.");
    if (!this.files.some((file) => file.id === id)) throw new Error("The attachment was deleted while it was opening.");
    const alreadyResolved = this.urls.get(id);
    if (alreadyResolved) return alreadyResolved;
    const boundary = bytes.indexOf(10);
    if (boundary < 0) throw new Error("The local attachment is damaged.");
    const header = z.object({ name: z.string(), type: z.string() }).parse(
      decodeJson(bytes.slice(0, boundary).buffer),
    );
    const url = URL.createObjectURL(new Blob([bytes.slice(boundary + 1)], { type: header.type }));
    this.urls.set(id, url);
    return url;
  };

  exportBackup = async () => {
    await this.queue;
    this.requireKey();
    if (this.state.error) throw new Error("Resolve the save error before creating a backup.");
    const snapshot = await this.db.read();
    return JSON.stringify({ format: "thinkspace-vault", version: 1, ...snapshot }, (_key, value: unknown) => {
      if (!(value instanceof ArrayBuffer)) return value;
      const bytes = new Uint8Array(value);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return { base64: btoa(binary) };
    });
  };

  restoreBackup = async (text: string) => {
    if (this.state.status !== "setup") {
      throw new Error("Backups can only be restored into a new, empty vault.");
    }
    await this.acquireLock();
    try {
      if ((await this.db.read()).metadata) {
        throw new Error("A vault already exists in this browser. It has not been overwritten.");
      }
      const parsed: unknown = JSON.parse(text, (_key, value: unknown) => {
        if (typeof value !== "object" || value === null || !("base64" in value)) return value;
        if (typeof value.base64 !== "string" || Object.keys(value).length !== 1) {
          throw new Error("The backup contains invalid encrypted data.");
        }
        return Uint8Array.from(atob(value.base64), (character) => character.charCodeAt(0)).buffer;
      });
      const backup = backupSchema.parse(parsed);
      const ids = new Set(backup.documents.map((document) => document.id));
      const fileIds = new Set(backup.files.map((file) => file.id));
      if (
        ids.size !== backup.documents.length || fileIds.size !== backup.files.length ||
        backup.files.some((file) => !ids.has(file.documentId))
      ) {
        throw new Error("The backup contains duplicate records or missing documents.");
      }
      await this.db.write(backup);
      this.setState({ status: "locked", error: undefined });
    } finally {
      await this.clearSecrets();
    }
  };
}
