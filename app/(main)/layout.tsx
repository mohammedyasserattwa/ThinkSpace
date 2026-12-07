"use client";

import React from "react";
import { Spinner } from "@/components/spinner";
import {Navigation} from "./_components/navigation";
import { SearchCommand } from "@/components/search-command";
import { useVault } from "@/components/providers/local-vault-provider";
import { VaultUnlock } from "@/components/vault-unlock";

const MainLayout = ( {children} : {
    children: React.ReactNode;
}) => {
    const { status, error, pendingWrites } = useVault();

    if (status === "loading") {
        return (
            <div className="h-full flex items-center justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    if (status === "error") {
        return <div role="alert" className="p-8">{error} Reload to retry. Stored data has not been deleted.</div>;
    }

    if (status !== "unlocked") {
        return <VaultUnlock />;
    }
    return ( 
    <div className="h-full flex dark:bg-[#1F1F1F]">
         <Navigation />
         <main className="h-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
            <SearchCommand />
            {error && <p role="alert" className="bg-destructive text-destructive-foreground p-3 mt-14">Changes could not be saved: {error} Keep this window open and retry the edit.</p>}
            <p role="status" aria-live="polite" className="sr-only">{pendingWrites ? "Saving locally" : error ? "Save failed" : "Saved on this device"}</p>
            {children} 
         </main>
    </div> 
    );
}
 
export default MainLayout;