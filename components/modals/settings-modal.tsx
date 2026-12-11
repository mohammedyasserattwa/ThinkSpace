"use client";

import {
    Dialog,
    DialogContent,
    DialogHeader
} from "@/components/ui/dialog";

import { useSettings } from "@/hooks/use-settings";

import { Label } from "@/components/ui/label";

import { ModeToggle } from "@/components/mode-toggle";
import { InstallAppButton } from "@/components/install-app-button";
import { VaultAccessSettings } from "@/components/vault-access-settings";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";

export const SettingsModal = () => {
    const settings = useSettings();
    const { vault, pendingWrites } = useVault();
    const downloadBackup = async () => {
        try {
            const backup = await vault.exportBackup();
            const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = `thinkspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            notifyVaultError(error);
        }
    };
    return (
        <Dialog open={settings.isOpen} onOpenChange={settings.onClose} >
            <DialogContent className="settings-scrollbar max-h-[85vh] overflow-y-auto">
                <DialogHeader className="border-b pb-3">
                    <DialogTitle>My Settings</DialogTitle>
                    <DialogDescription>Customize ThinkSpace and manage your local vault.</DialogDescription>
                </DialogHeader>
                <div className="flex items-center justify-between">
                    <div className="flex flex-col gap-y-1">
                        <Label>Appearance</Label>
                        <span className="text-[0.8rem] text-muted-foreground">
                            Customize how ThinkSpace looks on your device
                        </span>
                    </div>
                    <ModeToggle />
                </div>
                <VaultAccessSettings />
                <div className="flex flex-col gap-y-3 border-t pt-3">
                    <Label>Desktop app</Label>
                    <p className="text-[0.8rem] text-muted-foreground">
                        Install ThinkSpace in its own window. In Chrome or Edge,
                        use the install icon in the address bar or the browser
                        menu. In Safari on macOS Sonoma or later, choose File &gt;
                        Add to Dock. Your local vault works offline after the
                        app has been loaded and its offline files are ready.
                    </p>
                    <div><InstallAppButton /></div>
                </div>
                <div className="flex flex-col gap-y-3 border-t pt-3">
                    <Label>Encrypted local vault</Label>
                    <p className="text-[0.8rem] text-muted-foreground">
                        Notes and attachments stay in this browser profile on this device.
                        Nothing is synced to a cloud database. Clearing site data deletes
                        the vault, and forgotten passphrases cannot be recovered.
                        Download backups regularly and keep them somewhere safe.
                        Restore a backup from the setup screen in a new browser profile.
                    </p>
                    <Button variant="outline" disabled={pendingWrites > 0} onClick={downloadBackup}>
                        Download encrypted backup
                    </Button>
                    <Button variant="outline" onClick={() => {
                        settings.onClose();
                        void vault.lock().catch(notifyVaultError);
                    }}>Lock vault</Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}