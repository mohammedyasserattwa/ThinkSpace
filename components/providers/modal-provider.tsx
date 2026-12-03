"use client";

import {useState, useEffect} from "react";
import { SettingsModal } from "@/components/modals/settings-modal";
import { CoverImageModal } from "../modals/cover-image-modal";
import { useVault } from "./local-vault-provider";

export const ModalProvider = () => {
    const [isMounted, setIsMounted] = useState(false);
    const { status } = useVault();

    useEffect(() => {
        setIsMounted(true);
    }, [])

    if (!isMounted || status !== "unlocked") {
        return null;
    }

    return (
        <>
            <SettingsModal />
            <CoverImageModal />
        </>
    )
}
