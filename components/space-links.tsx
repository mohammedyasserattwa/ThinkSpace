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
    <span className="flex size-9 shrink-0 items-center justify-center rounded border border-yellow-300 bg-yellow-50 text-neutral-600">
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
    <div className={cn(
      "grid shrink-0 overflow-hidden transition-[grid-template-rows,width] duration-300 ease-out motion-reduce:transition-none md:grid-rows-[1fr]",
      open ? "grid-rows-[1fr] md:w-80" : "grid-rows-[0fr] md:w-0",
    )}>
      <div className="min-h-0 overflow-hidden px-4 pb-0 md:w-80 md:pl-2">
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
            "my-3 min-h-64 rounded-[14px_9px_16px_8px] border-2 border-dotted border-yellow-500 bg-yellow-50 p-3 text-neutral-900 shadow-md transition-transform duration-300 ease-out motion-reduce:transition-none dark:bg-yellow-100",
            open ? "translate-x-0" : "translate-x-full",
          )}
        >
          <header className="mb-3 flex items-center justify-between gap-3 border-b border-yellow-300 pb-2">
            <div className="flex items-center gap-2">
              <Link2 className="size-4 -rotate-12" aria-hidden="true" />
              <h2 id="space-links-heading" className="text-sm font-semibold">Space links</h2>
            </div>
            <Button ref={closeButton} type="button" variant="ghost" size="icon" className="size-8 hover:bg-yellow-200 hover:text-neutral-900" onClick={onClose} aria-label="Hide space links">
              <X className="size-4" aria-hidden="true" />
            </Button>
          </header>

          {!document.isArchived && (
            <form onSubmit={addLink} className="mb-3 grid gap-1.5">
              <label htmlFor="space-link-url" className="text-xs font-medium">Link URL</label>
              <Input id="space-link-url" className="border-yellow-300 bg-white/60 placeholder:text-neutral-500 focus-visible:ring-neutral-700 focus-visible:ring-offset-yellow-50" type="url" placeholder="https://example.com" value={url}
                onChange={(event) => setUrl(event.target.value)} required maxLength={4096}
                aria-describedby={error ? "space-link-error" : undefined} />
              <label htmlFor="space-link-title" className="text-xs font-medium">Label (optional)</label>
              <Input id="space-link-title" className="border-yellow-300 bg-white/60 placeholder:text-neutral-500 focus-visible:ring-neutral-700 focus-visible:ring-offset-yellow-50" placeholder="Project reference" value={title}
                onChange={(event) => setTitle(event.target.value)} maxLength={120} />
              {error && <p id="space-link-error" role="alert" className="text-sm text-red-800">{error}</p>}
              <Button type="submit" size="sm" variant="ghost" className="mt-1 justify-self-start border border-yellow-400 bg-yellow-100 text-neutral-900 hover:bg-yellow-200 hover:text-neutral-900" disabled={saving}>
                <Plus className="mr-1 size-4" aria-hidden="true" />
                {saving ? "Saving…" : "Add link"}
              </Button>
            </form>
          )}

          {document.links.length === 0 && (
            <p className="border-t border-dotted border-yellow-400 pt-3 text-xs text-neutral-600">
              No links saved to this page yet.
            </p>
          )}
          <ul className="max-h-64 space-y-2 overflow-y-auto p-0.5">
            {document.links.map((link) => {
              const { origin, hostname } = new URL(link.url);
              const label = link.title || hostname;
              return (
                <li key={link.id} className="flex items-center rounded-md border border-yellow-400 bg-yellow-100 pr-1 shadow-sm">
                  <a href={link.url} target="_blank" rel="noopener noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-neutral-900">
                    <LinkFavicon origin={origin} open={open} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{label}</span>
                      <span className="block truncate text-xs text-neutral-600">{link.url}</span>
                    </span>
                    <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {!document.isArchived && (
                    <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 hover:bg-yellow-200 hover:text-neutral-900"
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
    </div>
  );
}
