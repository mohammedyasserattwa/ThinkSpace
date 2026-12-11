"use client";

import { useEffect, useRef, useState } from "react";
import { Fingerprint, KeyRound, LockKeyhole, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { platformUnlockAvailable } from "@/lib/vault-access";
import { cn } from "@/lib/utils";

type AccessPanel = "pin" | "platform" | "reset";

export function VaultAccessSettings() {
  const { vault, access, accessError } = useVault();
  const [panel, setPanel] = useState<AccessPanel | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [platformSupport, setPlatformSupport] = useState<"checking" | "available" | "unavailable" | "error">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pinTrigger = useRef<HTMLButtonElement>(null);
  const platformTrigger = useRef<HTMLButtonElement>(null);
  const resetTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void platformUnlockAvailable().then((available) => {
      if (active) setPlatformSupport(available ? "available" : "unavailable");
    }).catch((error: unknown) => {
      console.error("Could not check device unlock support:", error);
      if (active) setPlatformSupport("error");
    });
    return () => { active = false; };
  }, []);

  const clearFields = () => {
    setPassphrase("");
    setPin("");
    setConfirmation("");
    setError("");
  };

  const closePanel = () => {
    const trigger = panel === "pin" ? pinTrigger : panel === "platform" ? platformTrigger : resetTrigger;
    setPanel(null);
    clearFields();
    trigger.current?.focus();
  };

  const togglePanel = (next: AccessPanel) => {
    if (panel === next) closePanel();
    else {
      clearFields();
      setPanel(next);
    }
  };

  const changeAccess = async (operation: () => Promise<void>, success: string) => {
    setBusy(true);
    setError("");
    try {
      await operation();
      clearFields();
      toast.success(success);
    } catch (error) {
      console.error("Could not change vault access:", error);
      setError(error instanceof Error ? error.message : "Could not change vault access.");
    } finally {
      setBusy(false);
    }
  };

  const pinStatus = !access.pinEnabled ? "Not set up"
    : access.pinAttemptsRemaining === 0 ? "Locked out" : "Enabled";
  const platformStatus = access.platformEnabled ? "Enabled"
    : platformSupport === "available" ? "Ready to set up"
      : platformSupport === "checking" ? "Checking support" : "Unavailable";
  const platformHelp = {
    checking: "Checking Windows Hello / device unlock support...",
    available: "Your browser can request device verification. Encryption support is checked during enrollment.",
    unavailable: "No platform authenticator detected. Set up Windows Hello in Windows Settings > Accounts > Sign-in options, then reopen this dialog in Chrome or Edge on Windows.",
    error: "Could not check device unlock support. Close and reopen Settings to retry. Your passphrase and PIN remain available.",
  }[platformSupport];
  const passphraseField = (
    <div className="space-y-1.5">
      <Label htmlFor="settings-passphrase">Confirm your current passphrase</Label>
      <Input id="settings-passphrase" type="password" autoComplete="current-password"
        aria-describedby="settings-passphrase-help" required value={passphrase} disabled={busy}
        onChange={(event) => setPassphrase(event.target.value)} />
      <p id="settings-passphrase-help" className="text-xs text-muted-foreground">
        Passphrase confirmation is required before changing unlock options.
      </p>
    </div>
  );
  const feedback = (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {busy && <p role="status" className="text-xs">Updating unlock options...</p>}
    </>
  );

  return (
    <section className="space-y-3 border-t pt-3" aria-labelledby="security-settings-title">
      <div>
        <h3 id="security-settings-title" className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Security and unlock options
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose how to unlock this browser&apos;s vault.
        </p>
      </div>
      {accessError && <p role="alert" className="text-sm text-destructive">{accessError}</p>}
      <div className="flex items-start gap-3 rounded-lg bg-muted/50 p-3">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-sm font-medium">Passphrase</span>
            <span className="text-xs text-muted-foreground">Always available</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Keep it safe. It is needed to restore backups and change unlock options.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button ref={pinTrigger} type="button" variant="outline" disabled={busy}
          aria-label={access.pinEnabled ? "Manage PIN" : "Set up PIN"}
          aria-expanded={panel === "pin"} aria-controls="security-method-panel"
          aria-describedby="pin-method-status"
          className={cn("h-auto flex-col items-start gap-2 rounded-lg p-3 text-left whitespace-normal",
            panel === "pin" && "border-primary bg-accent")}
          onClick={() => togglePanel("pin")}>
          <KeyRound aria-hidden="true" />
          <span>4-digit PIN</span>
          <span id="pin-method-status" className={cn("text-xs text-muted-foreground",
            access.pinEnabled && access.pinAttemptsRemaining === 0 && "text-destructive")}>
            {pinStatus}
          </span>
          <span className="text-xs">{access.pinEnabled ? "Manage PIN" : "Set up PIN"}</span>
        </Button>
        <Button ref={platformTrigger} type="button" variant="outline" disabled={busy}
          aria-label={access.platformEnabled ? "Manage Windows Hello" : "Set up Windows Hello"}
          aria-expanded={panel === "platform"} aria-controls="security-method-panel"
          aria-describedby="platform-method-status"
          className={cn("h-auto flex-col items-start gap-2 rounded-lg p-3 text-left whitespace-normal",
            panel === "platform" && "border-primary bg-accent")}
          onClick={() => togglePanel("platform")}>
          <Fingerprint aria-hidden="true" />
          <span>Windows Hello</span>
          <span id="platform-method-status" className="text-xs text-muted-foreground">{platformStatus}</span>
          <span className="text-xs">{access.platformEnabled ? "Manage device unlock" : "Set up device unlock"}</span>
        </Button>
      </div>
      {(panel === "pin" || panel === "platform") && (
        <div id="security-method-panel" role="region" aria-labelledby="security-method-title"
          className="space-y-3 rounded-lg border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 id="security-method-title" className="text-sm font-medium">
              {panel === "pin" ? "Set up or change your PIN" : "Windows Hello / device unlock"}
            </h4>
            <Button type="button" variant="ghost" size="icon" disabled={busy}
              aria-label="Close unlock method settings" onClick={closePanel}>
              <X aria-hidden="true" />
            </Button>
          </div>
          {panel === "pin" ? (
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              void changeAccess(async () => {
                if (pin !== confirmation) throw new Error("The PINs do not match.");
                await vault.enablePin(passphrase, pin);
              }, "4-digit PIN enabled on this device.");
            }}>
              <p className="text-xs text-muted-foreground">
                A convenience lock, weaker than a passphrase. Five failed attempts disable PIN
                access until you re-enable it here. Local limits cannot protect against
                malicious scripts or someone controlling your browser profile.
              </p>
              {passphraseField}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-pin">New 4-digit PIN</Label>
                  <Input id="settings-pin" type="password" inputMode="numeric" autoComplete="off"
                    pattern="[0-9]{4}" minLength={4} maxLength={4} required disabled={busy}
                    value={pin} onChange={(event) => setPin(event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="settings-pin-confirm">Confirm PIN</Label>
                  <Input id="settings-pin-confirm" type="password" inputMode="numeric" autoComplete="off"
                    pattern="[0-9]{4}" minLength={4} maxLength={4} required disabled={busy}
                    value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy || !passphrase}>
                  {access.pinEnabled ? access.pinAttemptsRemaining === 0 ? "Re-enable PIN" : "Save PIN" : "Enable PIN"}
                </Button>
                {access.pinEnabled && (
                  <Button type="button" variant="outline" disabled={busy || !passphrase}
                    onClick={() => void changeAccess(() => vault.disableAccess(passphrase, "pin"), "PIN access removed.")}>
                    Remove PIN
                  </Button>
                )}
              </div>
              {feedback}
            </form>
          ) : (
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              void changeAccess(() => vault.enablePlatform(passphrase), "Encrypted device unlock enabled.");
            }}>
              <p id="platform-unlock-help" className="text-xs text-muted-foreground"
                role={platformSupport === "error" ? "alert" : "status"}>{platformHelp}</p>
              <p className="text-xs text-muted-foreground">
                Requires WebAuthn PRF encryption, not just Windows Hello support. Setup may
                ask you to verify twice. No insecure fallback is used.
              </p>
              {passphraseField}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy || !passphrase || platformSupport !== "available"}
                  aria-describedby="platform-unlock-help settings-passphrase-help">
                  {access.platformEnabled ? "Replace device unlock" : "Enable Windows Hello"}
                </Button>
                {access.platformEnabled && (
                  <Button type="button" variant="outline" disabled={busy || !passphrase}
                    onClick={() => void changeAccess(() => vault.disableAccess(passphrase, "platform"), "Device unlock removed from ThinkSpace.")}>
                    Remove device unlock
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Removing it here does not delete the credential from your OS credential manager.
              </p>
              {feedback}
            </form>
          )}
        </div>
      )}
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-medium">Remember me</h4>
          <span className="text-xs text-muted-foreground">
            {access.rememberedUntil
              ? `Until ${new Date(access.rememberedUntil).toLocaleDateString()}` : "Off"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Opt in on the unlock screen for 30 days without a prompt. Only use this on a
          private device: anyone using this browser profile can open your vault.
          Lock vault clears remembered access.
        </p>
        {access.rememberedUntil && (
          <Button type="button" variant="outline" size="sm" disabled={busy}
            onClick={() => {
              setPanel(null);
              clearFields();
              void changeAccess(vault.forgetRememberedAccess, "Remembered access cleared.");
            }}>
            Forget remembered access
          </Button>
        )}
        {!panel && feedback}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Want to go back to passphrase only?</p>
        <Button ref={resetTrigger} type="button" variant="ghost" size="sm" disabled={busy}
          aria-expanded={panel === "reset"} aria-controls="security-reset-panel"
          className="text-destructive hover:text-destructive" onClick={() => togglePanel("reset")}>
          Reset device access
        </Button>
      </div>
      {panel === "reset" && (
        <form id="security-reset-panel" className="space-y-3 rounded-lg border border-destructive/40 p-3"
          aria-labelledby="security-reset-title" onSubmit={(event) => {
            event.preventDefault();
            void changeAccess(() => vault.disableAccess(passphrase, "all"),
              "All device unlock options cleared. Your passphrase still works.");
          }}>
          <div className="flex items-center justify-between gap-2">
            <h4 id="security-reset-title" className="text-sm font-medium">Reset device access</h4>
            <Button type="button" variant="ghost" size="icon" disabled={busy}
              aria-label="Close device access reset" onClick={closePanel}>
              <X aria-hidden="true" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Removes PIN, Windows Hello, and remembered access from this browser.
            Your notes and passphrase are not changed.
          </p>
          {passphraseField}
          <Button type="submit" variant="destructive" disabled={busy || !passphrase}>
            Forget all device access
          </Button>
          {feedback}
        </form>
      )}
    </section>
  );
}
