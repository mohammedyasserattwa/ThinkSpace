"use client"

import {
    BlockNoteSchema,
    defaultInlineContentSpecs
} from "@blocknote/core"

import {
    SuggestionMenuController,
    useCreateBlockNote,
    type DefaultReactSuggestionItem
} from "@blocknote/react"

import {
    BlockNoteView
} from "@blocknote/mantine"

import "@blocknote/mantine/style.css"
import { useTheme } from "next-themes"
import { useMemo } from "react"
import { KeyRound, Link2 } from "lucide-react"
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider"
import { createSpaceLinkMention } from "@/components/space-link-mention"
import { createSpaceSecretMention } from "@/components/space-secret-mention"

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
    const document = documents.find((item) => item._id === documentId)
    const schema = useMemo(() => BlockNoteSchema.create({
        inlineContentSpecs: {
            ...defaultInlineContentSpecs,
            spaceLinkMention: createSpaceLinkMention(vault),
            spaceSecretMention: createSpaceSecretMention(vault),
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

    async function getMentions(query: string): Promise<DefaultReactSuggestionItem[]> {
        const search = query.trim().toLowerCase()
        const links = (document?.links ?? []).filter((link) =>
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
        const secrets = (document?.secrets ?? []).filter((secret) =>
            secret.title.toLowerCase().includes(search),
        ).map((secret) => ({
            title: secret.title,
            subtext: "Secret",
            icon: <KeyRound size={16} />,
            onItemClick: () => editor.insertInlineContent([{
                type: "spaceSecretMention",
                props: { documentId, secretId: secret.id, label: secret.title },
            }]),
        }))
        return [...links, ...secrets]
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
            {editable && document && (document.links.length > 0 || document.secrets.length > 0) && (
                <SuggestionMenuController triggerCharacter="@" getItems={getMentions} />
            )}
        </BlockNoteView>
    )
}

export default Editor;
