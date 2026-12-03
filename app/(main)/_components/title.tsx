"use client";

import type { LocalDocument } from "@/lib/local-vault";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { useState, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface TitleProps {
    initialData: LocalDocument;
}

export const Title = ({
    initialData
}: TitleProps) => {
    const inputRef = useRef<HTMLInputElement>(null);

    const { vault } = useVault();
    const [isEditting, setIsEditting] = useState(false);
    const [title, setTitle] = useState(initialData.title || "Untitled");
    const enableInput = () => {
        setTitle(initialData.title)
        setIsEditting(true)
        setTimeout(() => {
            inputRef.current?.focus();
            inputRef.current?.setSelectionRange(0, inputRef.current.value.length)
        }, 0)
    }

    const disableInput = () => {
        setIsEditting(false)
    }

    const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setTitle(e.target.value)
        void vault.update({
            id: initialData._id,
            title: e.target.value || "Untitled"
        }).catch(notifyVaultError);
    }

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if(e.key === "Enter"){
            disableInput()
        }
    }
    return (<div className="flex items-center gap-x-1">
        {!!initialData.icon && <p>{initialData.icon}</p>}
        {isEditting ? (
            <Input 
                ref = {inputRef}
                onClick={enableInput}
                onBlur={disableInput}
                onChange={onChange}
                onKeyDown={onKeyDown}
                value = {title}
                className="h-7 px-2 focus-visibile:ring-transparent"
            />
        ):(
            <Button className="font-normal h-auto p-1" onClick={enableInput} variant="ghost" size="sm">
                <span className="truncate">
                    {initialData?.title}
                </span>
            </Button>
        )}
    </div>)
}

Title.Skeleton = function TitleSkeleton() {
    return (
        <Skeleton className="h-6 w-20 rounded-md" />
    )
}