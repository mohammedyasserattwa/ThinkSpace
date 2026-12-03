"use client";

import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const VaultUnlock = () => {
  const { vault, status } = useVault();
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const creating = status === "setup";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (creating && passphrase !== confirmation) {
      setError("The passphrases do not match.");
      return;
    }
    setBusy(true);
    try {
      await vault.unlock(passphrase);
      setPassphrase("");
      setConfirmation("");
      if (creating && navigator.storage?.persist) {
        void navigator.storage.persist().then((persistent) => {
          if (!persistent) toast.warning("Persistent storage was not granted. Keep an encrypted backup from Settings.");
        }).catch((error: unknown) => {
          console.error("Could not request persistent storage:", error);
          toast.warning("Keep an encrypted backup; persistent browser storage could not be requested.");
        });
      }
    } catch (error) {
      console.error("Unable to unlock the local vault:", error);
      setError(error instanceof Error ? error.message : "Unable to unlock the local vault.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-md space-y-5">
        <LockKeyhole className="h-10 w-10" aria-hidden="true" />
        <h1 className="text-2xl font-bold">{creating ? "Create your local vault" : "Unlock your local vault"}</h1>
        <p className="text-sm text-muted-foreground">
          No account or cloud database. Your notes and attachments are encrypted on this device.
          Your passphrase is never sent to a server.
        </p>
        {creating && (
          <p className="text-sm font-medium">
            Choose at least 12 characters. A forgotten passphrase cannot be recovered.
            Clearing browser data deletes your vault. Keep an encrypted backup from Settings.
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="vault-passphrase">Passphrase</Label>
          <Input id="vault-passphrase" type="password" autoComplete={creating ? "new-password" : "current-password"}
            value={passphrase} onChange={(event) => setPassphrase(event.target.value)}
            minLength={creating ? 12 : undefined} required disabled={busy} autoFocus />
        </div>
        {creating && (
          <div className="space-y-2">
            <Label htmlFor="vault-confirmation">Confirm passphrase</Label>
            <Input id="vault-confirmation" type="password" autoComplete="new-password"
              value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
              minLength={12} required disabled={busy} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Opening vault..." : creating ? "Create vault" : "Unlock vault"}
        </Button>
        {creating && (
          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="vault-backup">Or restore an encrypted ThinkSpace backup</Label>
            <Input id="vault-backup" type="file" accept=".json,application/json" disabled={busy}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setBusy(true);
                setError("");
                try {
                  await vault.restoreBackup(await file.text());
                  setPassphrase("");
                  setConfirmation("");
                } catch (error) {
                  console.error("Unable to restore the encrypted backup:", error);
                  setError("Could not restore this backup. Make sure it is an encrypted ThinkSpace backup and that no vault already exists.");
                } finally {
                  setBusy(false);
                }
              }} />
            <p className="text-xs text-muted-foreground">You will need the backup&apos;s original passphrase.</p>
          </div>
        )}
      </form>
    </div>
  );
};
