"use client";

import { LockKeyhole } from "lucide-react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";

const UserItem = () => {
    const { vault, pendingWrites } = useVault();
    return (
        <div className="flex items-center justify-between p-3 pr-10 gap-2">
            <div className="min-w-0">
                <p className="text-sm font-medium">My Space</p>
                <p className="text-xs text-muted-foreground">
                    {pendingWrites ? "Saving locally..." : "Encrypted on this device"}
                </p>
            </div>
            <Button size="icon" variant="ghost" className="shrink-0" aria-label="Lock vault"
                onClick={() => { void vault.lock().catch(notifyVaultError); }}>
                <LockKeyhole className="h-4 w-4" />
            </Button>
        </div>
    );
};

export default UserItem;
