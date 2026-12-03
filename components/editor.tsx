"use client"

import {
    BlockNoteEditor,
    PartialBlock
} from "@blocknote/core"

import {
    useCreateBlockNote
} from "@blocknote/react"

import {
    BlockNoteView
} from "@blocknote/mantine"

import "@blocknote/mantine/style.css"
import { useTheme } from "next-themes"
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider"

interface EditorProps {
    documentId: string;
    onChange: (value: string) => void;
    initialContent?: string;
    editable?: boolean;
}

const Editor = ({
    documentId,
    onChange,
    initialContent,
    editable = true
}: EditorProps) => {
    const { resolvedTheme } = useTheme()
    const { vault } = useVault()

    const handleUpload = async (file: File) => {
        try {
            return await vault.storeFile(file, documentId)
        } catch (error) {
            notifyVaultError(error)
            throw error
        }
    }

    const editor: BlockNoteEditor = useCreateBlockNote({
        initialContent: initialContent ? JSON.parse(initialContent) as PartialBlock[] : undefined,
        uploadFile: handleUpload,
        resolveFileUrl: vault.resolveFile,
    })

    const handleChange = () => {
        onChange(JSON.stringify(editor.topLevelBlocks, null, 2))
    }
    

    return (
        <BlockNoteView 
        editor={editor} 
        editable={editable} 
        onChange={handleChange} 
        formattingToolbar
        linkToolbar
        sideMenu
        emojiPicker
        filePanel
        tableHandles
        slashMenu
        theme={ resolvedTheme === "dark" ? "dark" : "light" }
        />
    )
}

export default Editor;