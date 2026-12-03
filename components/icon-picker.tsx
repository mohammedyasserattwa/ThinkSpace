"use client";

import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { useTheme } from "next-themes";

import {
    Popover,
    PopoverContent,
    PopoverTrigger
} from "@/components/ui/popover"
import React from "react";

interface IconPickerProps {
    onChange: (icon: string) => void;
    children: React.ReactNode;
    asChild?: boolean;
}

export const IconPicker = ({
    onChange,
    children,
    asChild
}: IconPickerProps) => {
    const { resolvedTheme } = useTheme();
    const theme = resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT;

    return (
        <Popover>
            <PopoverTrigger asChild = {asChild}>
                {children}
            </PopoverTrigger>
            <PopoverContent className="p-0 w-full border-none shadow-none">
                <EmojiPicker
                emojiStyle={EmojiStyle.NATIVE}
                height={350}
                theme={theme}
                onEmojiClick={(data) => onChange(data.emoji) }
                />

            </PopoverContent>
        </Popover>
    )
}