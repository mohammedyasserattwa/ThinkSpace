import type { EncryptedValue } from "./vault-crypto";
import type { VaultAccess } from "./vault-access";

export interface VaultMetadata {
  version: 1;
  iterations: number;
  salt: ArrayBuffer;
  check: EncryptedValue;
}

export interface EncryptedRecord {
  id: string;
  payload: EncryptedValue;
}

export interface EncryptedFile extends EncryptedRecord {
  documentId: string;
}

export interface VaultSnapshot {
  metadata?: VaultMetadata;
  access?: VaultAccess;
  documents: EncryptedRecord[];
  files: EncryptedFile[];
}

interface Changes {
  metadata?: VaultMetadata;
  access?: VaultAccess | null;
  documents?: EncryptedRecord[];
  files?: EncryptedFile[];
  deletedDocuments?: string[];
  deletedFiles?: string[];
}

export class VaultDatabase {
  private connection?: Promise<IDBDatabase>;

  constructor(private readonly name = "thinkspace-vault") {}

  private open() {
    if (!this.connection) {
      this.connection = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(this.name, 1);
        let failed = false;
        request.onupgradeneeded = () => {
          request.result.createObjectStore("metadata");
          request.result.createObjectStore("documents", { keyPath: "id" });
          request.result.createObjectStore("files", { keyPath: "id" });
        };
        request.onsuccess = () => {
          if (failed) {
            request.result.close();
            return;
          }
          request.result.onversionchange = () => request.result.close();
          resolve(request.result);
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => {
          failed = true;
          reject(new Error("Local storage is blocked. Close other ThinkSpace tabs and reload."));
        };
      });
    }
    return this.connection;
  }

  async read(): Promise<VaultSnapshot> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(["metadata", "documents", "files"], "readonly");
      const metadata: IDBRequest<VaultMetadata | undefined> =
        tx.objectStore("metadata").get("vault");
      const access: IDBRequest<VaultAccess | undefined> =
        tx.objectStore("metadata").get("access");
      const documents: IDBRequest<EncryptedRecord[]> =
        tx.objectStore("documents").getAll();
      const files: IDBRequest<EncryptedFile[]> = tx.objectStore("files").getAll();
      tx.oncomplete = () => resolve({
        metadata: metadata.result,
        access: access.result,
        documents: documents.result,
        files: files.result,
      });
      tx.onabort = () => reject(tx.error ?? new Error("Unable to read the local vault."));
      tx.onerror = () => reject(tx.error ?? new Error("Unable to read the local vault."));
    });
  }

  async write(changes: Changes): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(["metadata", "documents", "files"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Unable to save the local vault."));
      tx.onerror = () => reject(tx.error ?? new Error("Unable to save the local vault."));
      if (changes.metadata) tx.objectStore("metadata").add(changes.metadata, "vault");
      if (changes.access === null) tx.objectStore("metadata").delete("access");
      else if (changes.access) tx.objectStore("metadata").put(changes.access, "access");
      for (const record of changes.documents ?? []) tx.objectStore("documents").put(record);
      for (const record of changes.files ?? []) tx.objectStore("files").put(record);
      for (const id of changes.deletedDocuments ?? []) tx.objectStore("documents").delete(id);
      for (const id of changes.deletedFiles ?? []) tx.objectStore("files").delete(id);
    });
  }
}
