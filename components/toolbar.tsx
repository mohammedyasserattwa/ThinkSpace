"use client";

import type { LocalDocument } from "@/lib/local-vault";
import { IconPicker } from "./icon-picker";
import { Button } from "./ui/button";
import { ImageIcon, Smile, StickyNote, X } from "lucide-react";
import { ElementRef, useRef, useState } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import TextareaAutosize from "react-textarea-autosize";
import { useCoverImage } from "@/hooks/use-cover-image";
import { AIGenerateModal } from "@/components/modals/ai-generate-modal";
import { AI_ENABLED } from "@/lib/features";


interface ToolbarProps {
    onAIChange: (value: string) => void;
    initialData: LocalDocument;
    onAddSticky: () => void;
    isAddingSticky: boolean;
    preview?: boolean;
}

export const Toolbar = ({
    onAIChange,
    initialData,
    onAddSticky,
    isAddingSticky,
    preview,
}: ToolbarProps) => {
    const inputRef = useRef<ElementRef<"textarea">>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [value, setValue] = useState(initialData.title);



    const { vault } = useVault();
    const coverImage = useCoverImage()
    const enableInputs = () => {
        if (preview) return

        setIsEditing(true);
        setTimeout(() => {
            setValue(initialData.title);
            inputRef.current?.focus();
        }, 0);
    }

    const disableInputs = () => setIsEditing(false);

    const onInput = (value: string) => {
        setValue(value)
        void vault.update({
            id: initialData._id,
            title: value || "Untitled"
        }).catch(notifyVaultError);
    }

    const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter") {
            e.preventDefault()
            disableInputs();
        }
    }

    const onIconSelect = (icon:string) => {
        void vault.update({
            id: initialData._id,
            icon
        }).catch(notifyVaultError);
    }

    const onRemoveIcon = () => {
        void vault.removeIcon({
            id: initialData._id
        }).catch(notifyVaultError);
    }

    const handleAIGenerate = (text: string) => {
        onAIChange(text);
    };

    return (
      <div className="pl-[54px] group relative">
        <div className="opacity-100 flex flex-wrap items-center gap-1 py-4">
          {!!initialData.icon && !preview && (
            <>
              <IconPicker onChange={onIconSelect}>
                <Button
                  className="text-muted-foreground text-xs"
                  variant={"outline"}
                  size={"sm"}
                >
                  {initialData.icon}
                  <div>&nbsp;</div>
                  Edit Icon
                </Button>
              </IconPicker>

              <Button
                onClick={onRemoveIcon}
                className="text-muted-foreground text-xs"
                variant={"outline"}
                size={"sm"}
              >
                <X className="h-4 w-4" />
                Remove Icon
              </Button>
            </>
          )}
          {!initialData.icon && !preview && (
            <IconPicker asChild onChange={onIconSelect}>
              <Button
                className="text-muted-foreground text-xs"
                variant={"outline"}
                size={"sm"}
              >
                <Smile className="h-4 w-4 mr-2" />
                Add Icon
              </Button>
            </IconPicker>
          )}
          {!preview && AI_ENABLED && <AIGenerateModal onGenerate={handleAIGenerate} />}
          {!preview && !initialData.isArchived && (
            <Button className="text-muted-foreground text-xs" variant="outline" size="sm"
              onClick={onAddSticky} disabled={isAddingSticky}>
              <StickyNote className="h-4 w-4 mr-2" aria-hidden="true" />
              Add sticky note
            </Button>
          )}
          {!initialData.coverImage && !preview && (
            <Button
              className="text-muted-foreground text-xs"
              variant={"outline"}
              size={"sm"}
              onClick={coverImage.onOpen}
            >
              <ImageIcon className="h-4 w-4 mr-2" />
              Add Cover Image
            </Button>
          )}
        </div>
        {isEditing && !preview ? (
          <TextareaAutosize
            ref={inputRef}
            onBlur={disableInputs}
            onKeyDown={onKeyDown}
            value={value}
            onChange={(e) => onInput(e.target.value)}
            className="text-5xl bg-transparent font-bold break-words outline-none text-[#3F3F3F] dark:text-[#cfcfcf] resize-none"
          />
        ) : (
          <div className="flex justify-start items-center align-center mb-[10px]">
            <p className="text-6xl hover:opacity-75 transition">
              {initialData?.icon}
            </p>
            <div
              className="pd-[11.5px] text-5xl font-bold break-words text-[#3F3F3F] dark:text-[#cfcfcf]"
              onClick={enableInputs}
            >
              {initialData.title}
            </div>
          </div>
        )}
      </div>
    );

}
