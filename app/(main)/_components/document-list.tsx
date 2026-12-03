"use client";
import { useState } from "react";
import type { LocalDocument } from "@/lib/local-vault";
import { openDocument, useDocumentId } from "@/hooks/use-document-id";
import { useVault } from "@/components/providers/local-vault-provider";
import { Item } from "./item";
import { cn } from "@/lib/utils";
import { FileIcon } from "lucide-react";

interface DocumentListProps {
    parentDocumentId?: string;
    level?: number;
    data?: LocalDocument[];

}

export const DocumentList = ({
    parentDocumentId,
    level=0,
}: DocumentListProps) => {
    const documentId = useDocumentId();
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const onExpand = (id: string) => {
        setExpanded(prevExpanded => ({
                ...prevExpanded,
                [id]: !prevExpanded[id]
        }));
    }
    const { documents: allDocuments } = useVault();
    const documents = allDocuments
        .filter((document) => !document.isArchived && document.parentDocument === parentDocumentId)
        .sort((a, b) => b._creationTime - a._creationTime);

    const onRedirect = (id: string) => {
        openDocument(id);
    }

    if (documents === undefined) {
        return (
            <>
            <Item.Skeleton level={level} />
            {(level === 0) && (
                <>
                    <Item.Skeleton level={level} />
                    <Item.Skeleton level={level} />
                </>
            )}
            </>
        )
    }
    
    return (
        <>
            <p
                style={{
                paddingLeft: level ? `${(level * 12) + 25}px` : undefined
                }}
                className={cn(
                "hidden text-sm font-medium text-muted-foreground/80",
                expanded && "last:block",
                level === 0 && "hidden"
                )}
            >
                No Pages Inside</p>
            {documents.map((document) => (
                <div key={document._id}>
                    <Item 
                        id={document._id}
                        onClick={() => onRedirect(document._id)}
                        label = {document.title}
                        icon={FileIcon}
                        documentIcon={document.icon}
                        active={documentId === document._id}
                        level={level}
                        onExpand={() => onExpand(document._id)}
                        expanded = {expanded[document._id]}
                    />
                    {expanded[document._id] && (
                        <DocumentList
                            parentDocumentId={document._id}
                            level={level + 1}
                        />
                    )}
                </div>
            ))}
        </>
    )
}