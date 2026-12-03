"use client";

import { useDocumentId } from "@/hooks/use-document-id";
import { useLocalDocument } from "@/components/providers/local-vault-provider";
import { MenuIcon } from "lucide-react";
import { Title } from "./title";
import { Banner } from "./banner";
import { Menu } from "./menu";


interface NavbarProps {
    isCollapsed: boolean;
    onResetWidth: () => void;
}

export const Navbar = ({isCollapsed, onResetWidth} :NavbarProps) => {
    const documentId = useDocumentId();
    const document = useLocalDocument(documentId);

    if(document === undefined){
        return (
            <nav
            className="bg-background dark:bg-[#1f1f1f] px-3 py-2 w-full flex justify-between items-center"
            >
                <Title.Skeleton />
                <div className="flex items-center gap-x-2">
                    <Menu.Skeleton />
                </div>
            </nav>
        );
    }

    if(document === null) {
        return null;
    }

    return (
        <>
        <nav className="bg-background dark:bg-[#1f1f1f] px-3 py-2 w-full flex items-center gap-x-4">
            {isCollapsed && (
                <MenuIcon role="button" onClick={onResetWidth} className="h-6 w-6 text-muted-foreground" />
            )}
            <div className="flex items-center justify-between w-full">
                <Title initialData = {document} />
            </div>
            <div className="flex items-center gap-x-2">
                <Menu documentId={document._id} />
            </div>
        </nav>
        {document.isArchived && (
            <Banner documentId={document._id} />
        )}
        </>
    );
}