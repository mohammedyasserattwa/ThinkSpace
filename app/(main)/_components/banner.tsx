"use client";

import { Button } from "@/components/ui/button";
import { useVault } from "@/components/providers/local-vault-provider";
import { openDocument } from "@/hooks/use-document-id";
import { toast } from "sonner";
import { ConfirmModal } from "@/components/modals/confirm-modal";

interface BannerProps {
    documentId: string;

}

export const Banner = ({documentId}:BannerProps) => {
    const { vault } = useVault();
    const remove = vault.remove;
    const restore = vault.restore;

    const onRemove = () => {
        const promise = remove({id: documentId}).then(() => openDocument())
        toast.promise(promise, {
            loading: "Removing...",
            success: "Note Removed",
            error: "Failed to remove"
        })

    }


    const onRestore = () => {
        const promise = restore({id: documentId});

        toast.promise(promise, {
            loading: "Restoring...",
            success: "Note Restored",
            error: "Failed to restore"
        })
    }
    return (
        <div className="w-full bg-rose-500 text-center text-sm p-2 text-white flex items-center gap-x-2 justify-center">
            <p>
                This page is the Trash.
            </p>
            <Button size="sm" onClick={onRestore} variant="outline" className="border-white bg-transparent hover:bg-primary/5 text-white hover:text-white p-1 px-2 h-auto font-normal">
                Restore Page
            </Button>
            <ConfirmModal onConfirm={onRemove}>
                <Button size="sm" variant="outline" className="border-white bg-transparent hover:bg-primary/5 text-white hover:text-white p-1 px-2 h-auto font-normal">
                    Delete Forever
                </Button>
            </ConfirmModal>
        </div>
    )
}