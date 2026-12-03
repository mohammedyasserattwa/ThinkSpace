"use client";
import { useState } from "react";
import { useVault } from "@/components/providers/local-vault-provider";
import { openDocument, useDocumentId } from "@/hooks/use-document-id";
import { toast } from "sonner";
import { Spinner } from "@/components/spinner";
import { Search, Trash, Undo } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ConfirmModal } from "@/components/modals/confirm-modal";

export const TrashBox = () => {
    const activeDocumentId = useDocumentId();
    const { documents: allDocuments, vault } = useVault();
    const documents = allDocuments.filter((document) => document.isArchived);
    const restore = vault.restore;
    const remove = vault.remove;

    const [search, setSearch] = useState("")
    const filteredDocuments = documents?.filter(doc => doc.title.toLowerCase().includes(search.toLowerCase()))

    const onClick = (id:string) => {
        openDocument(id)
    }

    const onRestore = async (e: React.MouseEvent<HTMLDivElement, MouseEvent>, documentId: string) => {
        e.stopPropagation();
        const promise = restore({id: documentId})

        toast.promise(promise, {
            loading: "Restoring...",
            success: "Note Restored",
            error: "Failed to restore"
        })
    }

    const onRemove = async (documentId: string) => {

        const promise = remove({id: documentId}).then(() => {
            if (activeDocumentId === documentId) openDocument();
        })

        toast.promise(promise, {
            loading: "Removing...",
            success: "Note Removed",
            error: "Failed to remove"
        })

    }

    if(documents === undefined){
        return <div className="h-full flex items-center justify-center p-4">
            <Spinner size="lg" />
        </div>
    }

    return (
        <div className="text-sm">
            <div className="flex items-center gap-x-1 p-2">
                <Search className="h-4 w-4" />
                <Input 
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="h-7 px-2 focus-visible:ring-transparent bg-secondary "
                placeholder="Filter by page title"
                />
            </div>
            <div className="mt-2 px-1 pb-1">
                <p className="hidden last:block text-xs text-center text-muted-foreground">
                    No documents found.
                </p>
                {filteredDocuments?.map(document => (
                    <div 
                     key={document._id}
                     role="button" 
                     onClick={() => onClick(document._id)}
                     className="text-sm rounded-sm w-full hover:bg-primary/5 flex items-center text-primary justify-between"
                     >
                        <span className="truncate ">
                            {document.title}
                        </span>
                        <div
                        className="flex items-center"
                        >
                            <div
                            onClick={e => onRestore(e, document._id)}
                            role="button"
                            className="rounded-sm p-2 hover:bg-neutral-200 dark:hover:bg-neutral-600"
                            >
                                <Undo className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <ConfirmModal onConfirm = {() => onRemove(document._id)}>
                                <div className="rounded-sm p-2 hover:bg-neutral-200 dark:hover:bg-neutral-600" role="button">
                                    <Trash className="h-4 w-4 text-muted-foreground"/>
                                </div>
                            </ConfirmModal>
                            
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}