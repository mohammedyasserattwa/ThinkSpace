"use client";

import { createReactInlineContentSpec } from "@blocknote/react";
import { KeyRound } from "lucide-react";
import { useSyncExternalStore } from "react";
import { linkColors } from "@/components/space-link-visuals";
import { copySecret } from "@/lib/copy-secret";
import type { LocalVault } from "@/lib/local-vault";
import { cn } from "@/lib/utils";

export function createSpaceSecretMention(vault: LocalVault) {
  return createReactInlineContentSpec({
    type: "spaceSecretMention",
    propSchema: {
      documentId: { default: "" },
      secretId: { default: "" },
      label: { default: "" },
    },
    content: "none",
  }, {
    render: function SpaceSecretMention({ inlineContent }) {
      const { documentId, secretId, label } = inlineContent.props;
      const secret = useSyncExternalStore(
        vault.subscribe,
        () => vault.getSnapshot().documents.find((page) => page._id === documentId)
          ?.secrets.find((item) => item.id === secretId),
        () => undefined,
      );

      if (!secret) return <span>{label}</span>;

      return (
        <button type="button" contentEditable={false}
          aria-label={`Copy ${secret.title}`} title="Copy secret"
          onClick={(event) => {
            event.stopPropagation();
            void copySecret(secret.value);
          }}
          className={cn(
            "inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 align-middle text-[0.875em] font-medium leading-tight text-card-foreground hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
            secret.color ? linkColors[secret.color].card : "bg-card",
          )}>
          <KeyRound className="size-3.5" aria-hidden="true" />
          {secret.title}
        </button>
      );
    },
  });
}
