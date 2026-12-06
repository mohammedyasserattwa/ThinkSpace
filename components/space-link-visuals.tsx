"use client";

import { Check, Globe } from "lucide-react";
import { useState } from "react";
import { linkColorSchema, type LinkColor } from "@/lib/space-links";
import { cn } from "@/lib/utils";

export const linkColors = {
  rose: { label: "Rose", swatch: "bg-rose-200", card: "bg-rose-100 dark:bg-rose-950" },
  peach: { label: "Peach", swatch: "bg-orange-200", card: "bg-orange-100 dark:bg-orange-950" },
  butter: { label: "Butter", swatch: "bg-yellow-200", card: "bg-yellow-100 dark:bg-yellow-950" },
  lime: { label: "Lime", swatch: "bg-lime-200", card: "bg-lime-100 dark:bg-lime-950" },
  mint: { label: "Mint", swatch: "bg-emerald-200", card: "bg-emerald-100 dark:bg-emerald-950" },
  aqua: { label: "Aqua", swatch: "bg-cyan-200", card: "bg-cyan-100 dark:bg-cyan-950" },
  sky: { label: "Sky", swatch: "bg-sky-200", card: "bg-sky-100 dark:bg-sky-950" },
  lavender: { label: "Lavender", swatch: "bg-violet-200", card: "bg-violet-100 dark:bg-violet-950" },
  pink: { label: "Pink", swatch: "bg-pink-200", card: "bg-pink-100 dark:bg-pink-950" },
  slate: { label: "Slate", swatch: "bg-slate-200", card: "bg-slate-100 dark:bg-slate-950" },
} satisfies Record<LinkColor, { label: string; swatch: string; card: string }>;

export function LinkFavicon({ origin, compact = false }: { origin?: string; compact?: boolean }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "unavailable">("loading");
  const loaded = origin && status === "loaded";
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center text-muted-foreground", compact ? "size-3.5" : "size-9 rounded border border-border bg-background")}>
      {!loaded && <Globe className={compact ? "size-3.5" : "size-5"} aria-hidden="true" />}
      {origin && status !== "unavailable" && (
        // eslint-disable-next-line @next/next/no-img-element -- Load the favicon directly from the linked site.
        <img src={`${origin}/favicon.ico`} alt="" width={compact ? 14 : 20} height={compact ? 14 : 20}
          className={cn("absolute", !loaded && "opacity-0")}
          loading="lazy" referrerPolicy="no-referrer" onLoad={() => setStatus("loaded")}
          onError={() => setStatus("unavailable")} />
      )}
    </span>
  );
}

export function LinkColorChoices({ color, disabled, onSelect }: {
  color?: LinkColor;
  disabled?: boolean;
  onSelect: (color: LinkColor) => void;
}) {
  return (
    <div role="group" aria-label="Link color" className="flex flex-wrap gap-0.5 px-1 pb-1">
      {linkColorSchema.options.map((option) => (
        <button key={option} type="button" title={linkColors[option].label}
          aria-label={linkColors[option].label} aria-pressed={color === option} disabled={disabled}
          className="flex size-6 items-center justify-center rounded-md hover:bg-accent/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => onSelect(option)}>
          <span className={cn("flex size-5 items-center justify-center rounded border border-black/15 text-neutral-900", linkColors[option].swatch)}>
            {color === option && <Check className="size-3" aria-hidden="true" />}
          </span>
        </button>
      ))}
    </div>
  );
}
