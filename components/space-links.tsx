"use client";

import { ExternalLink, Globe, Link2, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocalDocument } from "@/lib/local-vault";
import { cn } from "@/lib/utils";

function LinkFavicon({ origin, open }: { origin: string; open: boolean }) {
  const [unavailable, setUnavailable] = useState(false);
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {unavailable || !open ? (
        <Globe className="size-5" aria-hidden="true" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- Load the favicon directly from the linked site.
        <img src={`${origin}/favicon.ico`} alt="" width={20} height={20}
          loading="lazy" referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
      )}
    </span>
  );
}

export function SpaceLinks({ document, open, onClose }: {
  document: LocalDocument;
  open: boolean;
  onClose: () => void;
}) {
  const { vault } = useVault();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);

  async function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await vault.addLink({ id: document._id, url, title });
      setUrl("");
      setTitle("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the link.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pointer-events-none fixed inset-y-0 right-0 z-40 w-[min(100%,25rem)] overflow-hidden">
      <aside
        id="space-links"
        aria-labelledby="space-links-heading"
        inert={!open}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
        className={cn(
          "absolute inset-x-3 bottom-4 top-16 flex flex-col overflow-y-auto rounded-[26px_18px_30px_20px] border-[3px] border-dotted border-violet-500 bg-violet-50 p-4 text-slate-900 shadow-xl shadow-violet-950/15 transition-transform duration-300 ease-out motion-reduce:transition-none dark:border-violet-400 dark:bg-slate-950 dark:text-slate-100 sm:inset-x-4 sm:bottom-6",
          open ? "pointer-events-auto translate-x-0" : "translate-x-[calc(100%+2rem)]",
        )}
      >
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="-rotate-12 rounded-xl border-2 border-dashed border-violet-400 bg-violet-100 p-2 text-violet-800 dark:bg-violet-950 dark:text-violet-200">
              <Link2 className="size-5" aria-hidden="true" />
            </span>
            <h2 id="space-links-heading" className="text-xl font-semibold">Space links</h2>
          </div>
          <Button ref={closeButton} type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Hide space links">
            <X className="size-5" aria-hidden="true" />
          </Button>
        </header>

        {!document.isArchived && (
          <form onSubmit={addLink} className="mb-4 grid gap-2 rounded-2xl border border-violet-200 bg-background/80 p-3 dark:border-violet-900">
            <label htmlFor="space-link-url" className="text-sm font-medium">Link URL</label>
            <Input id="space-link-url" type="url" placeholder="https://example.com" value={url}
              onChange={(event) => setUrl(event.target.value)} required maxLength={4096}
              aria-describedby={error ? "space-link-error" : undefined} />
            <label htmlFor="space-link-title" className="text-sm font-medium">Label (optional)</label>
            <Input id="space-link-title" placeholder="Project reference" value={title}
              onChange={(event) => setTitle(event.target.value)} maxLength={120} />
            {error && <p id="space-link-error" role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
            <Button type="submit" size="sm" className="mt-1 justify-self-start" disabled={saving}>
              <Plus className="mr-1 size-4" aria-hidden="true" />
              {saving ? "Saving…" : "Add link"}
            </Button>
          </form>
        )}

        {document.links.length === 0 && (
          <p className="rounded-2xl border border-dashed border-violet-300 p-4 text-sm text-muted-foreground">
            No links saved to this page yet.
          </p>
        )}
        <ul className="space-y-2">
          {document.links.map((link, index) => {
            const { origin, hostname } = new URL(link.url);
            const label = link.title || hostname;
            return (
              <li key={link.id} className={cn(
                "flex items-center gap-1 rounded-2xl border border-black/5 pr-1 shadow-sm dark:border-white/10",
                ["bg-violet-100 dark:bg-violet-950", "bg-amber-100 dark:bg-amber-950", "bg-teal-100 dark:bg-teal-950"][index % 3],
              )}>
                <a href={link.url} target="_blank" rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500">
                  <LinkFavicon origin={origin} open={open} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{label}</span>
                    <span className="block truncate text-xs text-slate-600 dark:text-slate-300">{link.url}</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                {!document.isArchived && (
                  <Button type="button" variant="ghost" size="icon" className="shrink-0"
                    aria-label={`Remove ${label}`}
                    onClick={() => void vault.removeLink({ id: document._id, linkId: link.id }).catch(notifyVaultError)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
