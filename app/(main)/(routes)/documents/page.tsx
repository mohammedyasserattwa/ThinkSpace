"use client";

import Image from "next/image";
import { Button } from "@/components/ui/button";
import { PlusCircle } from "lucide-react";
import { useVault } from "@/components/providers/local-vault-provider";
import { toast } from "sonner";
import { openDocument, useDocumentId } from "@/hooks/use-document-id";
import DocumentPage from "@/components/document-page";

const DocumentsPage = () => {
    const { vault } = useVault();
    const create = vault.create;
    const documentId = useDocumentId();
    const onCreate = () => {
        const promise = create({ title: "Untitled" })
        .then((documentId) => openDocument(documentId))
        toast.promise(promise, {
            loading: "Creating a new note...",
            success: "Note created successfully",
            error: "Failed to create note",
        })

    }

    if (documentId) return <DocumentPage key={documentId} documentId={documentId} />;

    return ( <div className="h-full flex flex-col items-center justify-center space-y-4">
        <Image className="dark:hidden" src="/empty.png" width={300} height={300} alt="Empty" />
        <Image className="hidden dark:block" src="/empty-dark.png" width={300} height={300} alt="Empty" />
        <h2
        className="text-lg font-medium"
        >
            Welcome to your local Space
        </h2>
        <Button
            onClick={onCreate}
        >
            <PlusCircle className="h-4 w-4 mr-2" />
                Create a note
        </Button>
    </div> );
}
 
export default DocumentsPage;