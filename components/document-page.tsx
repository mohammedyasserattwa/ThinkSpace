"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Cover } from "@/components/cover";
import { Toolbar } from "@/components/toolbar";
import { notifyVaultError, useLocalDocument, useVault } from "@/components/providers/local-vault-provider";
import { StickyNotes } from "@/components/sticky-notes";
import { SpaceLinks } from "@/components/space-links";
import { clampStickyPosition, STICKY_WIDTH } from "@/lib/sticky-notes";

const Editor = dynamic(() => import("@/components/editor"), { ssr: false });

const DocumentPage = ({ documentId }: { documentId: string }) => {
    const document = useLocalDocument(documentId);
    const { vault } = useVault();
    const [editorVersion, setEditorVersion] = useState(0);
    const [isAddingSticky, setIsAddingSticky] = useState(false);
    const [focusedStickyId, setFocusedStickyId] = useState<string>();
    const [linksOpen, setLinksOpen] = useState(false);
    const linksToggle = useRef<HTMLButtonElement>(null);
    const surfaceRef = useRef<HTMLDivElement>(null);

    const onChange = (content: string) => {
        void vault.update({ id: documentId, content }).catch(notifyVaultError);
    };

    if (!document) return <div className="p-16">Document not found in this local vault.</div>;

    const addSticky = async () => {
        const surface = surfaceRef.current;
        if (!surface) {
            notifyVaultError(new Error("The writing area is not ready. Please try adding the sticky note again."));
            return;
        }
        setIsAddingSticky(true);
        try {
            const offset = (document.stickyNotes.length % 5) * 24;
            const position = clampStickyPosition({
                x: surface.clientWidth - STICKY_WIDTH - 16 - offset, y: 16 + offset,
            }, { width: surface.clientWidth, height: surface.clientHeight });
            const stickyId = await vault.addStickyNote({ id: documentId, ...position });
            setFocusedStickyId(stickyId);
        } catch (error) {
            notifyVaultError(error);
        } finally {
            setIsAddingSticky(false);
        }
    };

    return (
        <div className="pb-40">
            <Cover url={document.coverImage} />
            <div className="md:max-w-3xl lg:max-w-4xl mx-auto">
                <Toolbar
                    key={documentId}
                    initialData={document}
                    onAddSticky={addSticky}
                    isAddingSticky={isAddingSticky}
                    linksOpen={linksOpen}
                    linksToggleRef={linksToggle}
                    onToggleLinks={() => setLinksOpen((open) => !open)}
                    onAIChange={async (content) => {
                        try {
                            await vault.update({ id: documentId, content });
                            setEditorVersion((version) => version + 1);
                        } catch (error) {
                            notifyVaultError(error);
                        }
                    }}
                />
            </div>
            <div className="flex flex-col md:flex-row">
                <SpaceLinks document={document} open={linksOpen} onClose={() => {
                    setLinksOpen(false);
                    linksToggle.current?.focus({ preventScroll: true });
                }} />
                <div className="min-w-0 flex-1 md:order-first">
                    <div ref={surfaceRef} className="relative mx-auto min-h-[max(65vh,240px)] md:max-w-3xl lg:max-w-4xl">
                        <Editor key={`${documentId}:${editorVersion}`} documentId={documentId}
                            onChange={onChange} initialContent={document.content} editable={!document.isArchived} />
                        <StickyNotes documentId={documentId} notes={document.stickyNotes}
                            surfaceRef={surfaceRef} focusId={focusedStickyId} readOnly={document.isArchived} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DocumentPage;
