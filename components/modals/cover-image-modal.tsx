"use client";

import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription
} from "@/components/ui/dialog"

import { useCoverImage } from "@/hooks/use-cover-image";

import { SingleImageDropzone } from "@/components/single-image-dropzone";
import { useState } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { useDocumentId } from "@/hooks/use-document-id";


export const CoverImageModal = () => {
    const documentId = useDocumentId()
    const { vault } = useVault()
    const [file, setFile] = useState<File>()
    const [isSubmitting, setIsSubmitting] = useState(false)

    const coverImage = useCoverImage()
    
    const onClose = () => {
        setFile(undefined)
        setIsSubmitting(false)
        coverImage.onClose()

    }

    const onChange = async (file?: File) => {
        if(file) {
            setIsSubmitting(true)
            setFile(file)

            try {
                const reference = await vault.storeFile(file, documentId)
                await vault.update({ id: documentId, coverImage: reference })
                onClose()
            } catch (error) {
                notifyVaultError(error)
            } finally {
                setIsSubmitting(false)
            }
        }
    }

    return (
        <Dialog open={coverImage.isOpen} onOpenChange={coverImage.onClose}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="text-center">
                        Cover Image
                    </DialogTitle>
                    <DialogDescription>Choose an image to encrypt and store on this device.</DialogDescription>
                </DialogHeader>
                <SingleImageDropzone
                    className="w-full outline-none"
                    disabled={isSubmitting}
                    value = {file}
                    onChange={onChange}
                />
            </DialogContent>
        </Dialog>
    )
}