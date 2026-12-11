"use client";

import { useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const VaultUnlock = () => {
  const { vault, status, access, accessError } = useVault();
  const [method, setMethod] = useState<"passphrase" | "pin">("passphrase");
  const [passphrase, setPassphrase] = useState("");
  const [pin, setPin] = useState("");
  const [remember, setRemember] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const creating = status === "setup";

  const openVault = async (operation: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await operation();
      setPassphrase("");
      setPin("");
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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (creating && passphrase !== confirmation) {
      setError("The passphrases do not match.");
      return;
    }
    await openVault(() => !creating && method === "pin"
      ? vault.unlockWithPin(pin, remember)
      : vault.unlock(passphrase, remember));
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
        {!creating && access.pinEnabled && (
          <div className="flex gap-2" role="group" aria-label="Unlock method">
            <Button type="button" variant={method === "passphrase" ? "default" : "outline"}
              aria-pressed={method === "passphrase"} disabled={busy}
              onClick={() => { setMethod("passphrase"); setPin(""); setError(""); }}>
              Passphrase
            </Button>
            <Button type="button" variant={method === "pin" ? "default" : "outline"}
              aria-pressed={method === "pin"} disabled={busy || access.pinAttemptsRemaining === 0}
              onClick={() => { setMethod("pin"); setPassphrase(""); setError(""); }}>
              4-digit PIN
            </Button>
          </div>
        )}
        {(creating || method === "passphrase") ? <div className="space-y-2">
          <Label htmlFor="vault-passphrase">Passphrase</Label>
          <Input id="vault-passphrase" type="password" autoComplete={creating ? "new-password" : "current-password"}
            value={passphrase} onChange={(event) => setPassphrase(event.target.value)}
            minLength={creating ? 12 : undefined} required disabled={busy} autoFocus />
        </div> : <div className="space-y-2">
          <Label htmlFor="vault-pin">4-digit PIN</Label>
          <Input id="vault-pin" type="password" inputMode="numeric" autoComplete="off"
            pattern="[0-9]{4}" minLength={4} maxLength={4} required disabled={busy} autoFocus
            value={pin} onChange={(event) => setPin(event.target.value)} />
          <p className="text-xs text-muted-foreground">
            {access.pinAttemptsRemaining} attempts remaining. After 5 failed attempts,
            use another method and re-enable your PIN in Settings.
          </p>
        </div>}
        {!creating && access.pinEnabled && access.pinAttemptsRemaining === 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            PIN access is disabled. Use your passphrase or device unlock,
            then re-enable your PIN with your passphrase in Settings.
          </p>
        )}
        {creating && (
          <div className="space-y-2">
            <Label htmlFor="vault-confirmation">Confirm passphrase</Label>
            <Input id="vault-confirmation" type="password" autoComplete="new-password"
              value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
              minLength={12} required disabled={busy} />
          </div>
        )}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <input id="vault-remember" type="checkbox" checked={remember} disabled={busy}
              onChange={(event) => setRemember(event.target.checked)} />
            <Label htmlFor="vault-remember">Remember me on this device for 30 days</Label>
          </div>
          <p className="text-xs text-muted-foreground">
            Only on a trusted device. Anyone using this browser profile can open the vault
            without a prompt. Lock vault clears remembered access.
          </p>
        </div>
        {accessError && <p role="alert" className="text-sm text-destructive">{accessError}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy || (!creating && method === "pin" && access.pinAttemptsRemaining === 0)} className="w-full">
          {busy ? "Opening vault..." : creating ? "Create vault" : "Unlock vault"}
        </Button>
        {!creating && access.platformEnabled && (
          <Button type="button" variant="outline" className="w-full" disabled={busy}
            onClick={() => void openVault(() => vault.unlockWithPlatform(remember))}>
            Use Windows Hello / device unlock
          </Button>
        )}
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
                  setPin("");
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
