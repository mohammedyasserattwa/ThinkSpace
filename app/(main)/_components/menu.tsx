"use client";


import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator
} from "@/components/ui/dropdown-menu"
import { openDocument } from "@/hooks/use-document-id";
import { useVault } from "@/components/providers/local-vault-provider";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MoreHorizontal, Trash } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface MenuProps {
    documentId: string;
}

export const Menu = ({
    documentId
}: MenuProps) => {
    const { vault } = useVault();
    const archive = vault.archive;
    const onArchive = () => {
        const promise = archive({ id: documentId }).then(() => openDocument());

        toast.promise(promise, {
            loading: "Archiving...",
            success: "Note Archived",
            error: "Failed to archive"
        })

    }
    return (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost">
                <MoreHorizontal className="h-4 w-4"  />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60" align="end" alignOffset={8} forceMount>
            <DropdownMenuItem onClick={onArchive}>
                <Trash className="h-4 w-4 mr-2" />
                Delete
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <div className="text-xs text-muted-foreground p-2">
                Stored in your encrypted local vault
            </div>
        </DropdownMenuContent>
    </DropdownMenu>
    )
}

Menu.Skeleton = function MenuSkeleton() {
    return (
        <Skeleton className="h-10 w-10"/>
    )
}