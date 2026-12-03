"use client";

import { cn } from "@/lib/utils";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { ImageIcon, X } from "lucide-react";
import { useCoverImage } from "@/hooks/use-cover-image";
import { useDocumentId } from "@/hooks/use-document-id";
import { notifyVaultError, useLocalFile, useVault } from "@/components/providers/local-vault-provider";
import { Skeleton } from "./ui/skeleton";

interface CoverImageProps {
    url?: string;
    preview?: boolean;
}

export const Cover = ({
    url,
    preview
}: CoverImageProps) => {
    const documentId = useDocumentId()
    const coverImage = useCoverImage()
    const { vault } = useVault()
    const imageUrl = useLocalFile(url)


    const onRemove = async () => {
        await vault.removeCoverImage({ id: documentId }).catch(notifyVaultError)
    }




    return (
        <div className={cn(
            "relative w-full h-[35vh] group",
            !url && "h-[12vh]",
            url && "bg-muted"
            )}>
            {
                !!imageUrl && (
                    <Image 
                        src={imageUrl}
                        unoptimized
                        fill
                        alt="Cover Image"
                        className="object-cover"
                    />
                )
            }
            {
                url && !preview && (
                    <div className="opacity-0 group-hover:opacity-100 absolute bottom-6 right-5 flex items-center gap-x-2">
                        <Button className="text-muted-foreground text-xs " onClick={() => coverImage.onReplace(url)} variant={"outline"} size={"sm"}>
                            <ImageIcon className="h-4 w-4 mr-2" />
                            Change Cover
                        </Button>
                        <Button className="text-muted-foreground text-xs " onClick={onRemove} variant={"outline"} size={"sm"}>
                            <X className="h-4 w-4 mr-2" />
                            Remove
                        </Button>
                    </div>
                )
            }
        </div>
    )
}

Cover.Skeleton = function CoverSkeleton() {
    return (
        <Skeleton className="w-full h-[12vh]" />
    )
}