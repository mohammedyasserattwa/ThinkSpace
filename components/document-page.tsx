"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Cover } from "@/components/cover";
import { Toolbar } from "@/components/toolbar";
import { notifyVaultError, useLocalDocument, useVault } from "@/components/providers/local-vault-provider";

const Editor = dynamic(() => import("@/components/editor"), { ssr: false });

const DocumentPage = ({ documentId }: { documentId: string }) => {
    const document = useLocalDocument(documentId);
    const { vault } = useVault();
    const [editorVersion, setEditorVersion] = useState(0);

    const onChange = (content: string) => {
        void vault.update({ id: documentId, content }).catch(notifyVaultError);
    };

    if (!document) return <div className="p-16">Document not found in this local vault.</div>;

    return (
        <div className="pb-40">
            <Cover url={document.coverImage} />
            <div className="md:max-w-3xl lg:max-w-4xl mx-auto">
                <Toolbar
                    key={documentId}
                    initialData={document}
                    onAIChange={async (content) => {
                        try {
                            await vault.update({ id: documentId, content });
                            setEditorVersion((version) => version + 1);
                        } catch (error) {
                            notifyVaultError(error);
                        }
                    }}
                />
                <Editor key={`${documentId}:${editorVersion}`} documentId={documentId}
                    onChange={onChange} initialContent={document.content} editable={!document.isArchived} />
            </div>
        </div>
    );
};

export default DocumentPage;
