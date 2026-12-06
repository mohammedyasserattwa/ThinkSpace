"use client";

import { createReactInlineContentSpec } from "@blocknote/react";
import { useSyncExternalStore } from "react";
import { LinkFavicon, linkColors } from "@/components/space-link-visuals";
import type { LocalVault } from "@/lib/local-vault";
import { cn } from "@/lib/utils";

export function createSpaceLinkMention(vault: LocalVault) {
  return createReactInlineContentSpec({
    type: "spaceLinkMention",
    propSchema: {
      documentId: { default: "" },
      linkId: { default: "" },
      label: { default: "" },
    },
    content: "none",
  }, {
    render: function SpaceLinkMention({ inlineContent }) {
      const { documentId, linkId, label } = inlineContent.props;
      const link = useSyncExternalStore(
        vault.subscribe,
        () => vault.getSnapshot().documents.find((page) => page._id === documentId)
          ?.links.find((item) => item.id === linkId),
        () => undefined,
      );

      if (!link) return <span>{label}</span>;

      const { origin, hostname } = new URL(link.url);
      return (
        <a href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}
          contentEditable={false} onClick={(event) => event.stopPropagation()}
          className={cn(
            "inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 align-middle text-[0.875em] font-medium leading-tight text-card-foreground no-underline hover:underline",
            link.color ? linkColors[link.color].card : "bg-card",
          )}>
          <LinkFavicon origin={origin} compact />
          {link.title || hostname}
        </a>
      );
    },
  });
}
