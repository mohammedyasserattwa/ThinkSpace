"use client";

import {
  createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode,
} from "react";
import { toast } from "sonner";
import { INITIAL_VAULT_STATE, LocalVault } from "@/lib/local-vault";

const VaultContext = createContext<LocalVault | null>(null);

export function notifyVaultError(error: unknown) {
  console.error("Local vault operation failed:", error);
  toast.error(error instanceof Error ? error.message : "The local vault operation failed.");
}

export const LocalVaultProvider = ({ children }: { children: ReactNode }) => {
  const [vault] = useState(() => new LocalVault());

  useEffect(() => {
    void vault.initialize().catch(notifyVaultError);
  }, [vault]);

  return <VaultContext.Provider value={vault}>{children}</VaultContext.Provider>;
};

export function useVault() {
  const vault = useContext(VaultContext);
  if (!vault) throw new Error("useVault must be used within a LocalVaultProvider.");
  const state = useSyncExternalStore(vault.subscribe, vault.getSnapshot, () => INITIAL_VAULT_STATE);
  return { ...state, vault };
}

export function useLocalDocument(id: string) {
  const { documents } = useVault();
  return documents.find((document) => document._id === id) ?? null;
}

export function useLocalFile(reference?: string) {
  const { vault } = useVault();
  const [resolved, setResolved] = useState<{ reference: string; url: string }>();

  useEffect(() => {
    let active = true;
    if (reference) {
      void vault.resolveFile(reference).then((url) => {
        if (active) setResolved({ reference, url });
      }).catch((error: unknown) => {
        if (active) notifyVaultError(error);
      });
    }
    return () => { active = false; };
  }, [reference, vault]);

  return resolved?.reference === reference ? resolved?.url : undefined;
}
