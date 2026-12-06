"use client"

import {
    BlockNoteSchema,
    defaultInlineContentSpecs
} from "@blocknote/core"

import {
    SuggestionMenuController,
    useCreateBlockNote
} from "@blocknote/react"

import {
    BlockNoteView
} from "@blocknote/mantine"

import "@blocknote/mantine/style.css"
import { useTheme } from "next-themes"
import { useMemo } from "react"
import { Link2 } from "lucide-react"
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider"
import { createSpaceLinkMention } from "@/components/space-link-mention"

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
    const { vault, documents } = useVault()
    const links = documents.find((document) => document._id === documentId)?.links
    const schema = useMemo(() => BlockNoteSchema.create({
        inlineContentSpecs: {
            ...defaultInlineContentSpecs,
            spaceLinkMention: createSpaceLinkMention(vault),
        },
    }), [vault])

    const handleUpload = async (file: File) => {
        try {
            return await vault.storeFile(file, documentId)
        } catch (error) {
            notifyVaultError(error)
            throw error
        }
    }

    const editor = useCreateBlockNote({
        schema,
        initialContent: initialContent ? JSON.parse(initialContent) as (typeof schema.PartialBlock)[] : undefined,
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
        >
            {editable && !!links?.length && (
                <SuggestionMenuController triggerCharacter="@" getItems={async (query) => {
                    const search = query.trim().toLowerCase()
                    return links.filter((link) =>
                        link.title.toLowerCase().includes(search) || link.url.toLowerCase().includes(search),
                    ).map((link) => {
                        const { hostname } = new URL(link.url)
                        const title = link.title || hostname
                        return {
                            title,
                            subtext: hostname,
                            icon: <Link2 size={16} />,
                            onItemClick: () => editor.insertInlineContent([{
                                type: "spaceLinkMention",
                                props: { documentId, linkId: link.id, label: title },
                            }]),
                        }
                    })
                }} />
            )}
        </BlockNoteView>
    )
}

export default Editor;
