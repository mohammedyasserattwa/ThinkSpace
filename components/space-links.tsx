"use client";

import { ChevronsRight, ExternalLink, Globe, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocalDocument } from "@/lib/local-vault";
import { cn } from "@/lib/utils";

function LinkFavicon({ origin, open }: { origin: string; open: boolean }) {
  const [unavailable, setUnavailable] = useState(false);
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground">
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
  const panel = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const [showForm, setShowForm] = useState(false);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (open && showForm) urlInput.current?.focus({ preventScroll: true });
  }, [open, showForm]);

  async function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await vault.addLink({ id: document._id, url, title });
      setUrl("");
      setTitle("");
      setShowForm(false);
      addButton.current?.focus({ preventScroll: true });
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
      <div className="min-h-0 overflow-hidden pl-4 md:w-80 md:pl-2">
        <aside
          id="space-links"
          ref={panel}
          aria-label="Space links"
          tabIndex={-1}
          inert={!open}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              onClose();
            }
          }}
          className={cn(
            "group relative my-3 min-h-64 rounded-[14px_0_0_8px] border-2 border-r-0 border-dashed border-muted-foreground/50 p-3 pr-10 text-foreground shadow-md outline-none transition-transform duration-300 ease-out motion-reduce:transition-none",
            open ? "translate-x-0" : "translate-x-full",
          )}
        >
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Hide space links"
            className="absolute right-2 top-[26px] size-7 transition-opacity motion-reduce:transition-none [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:pointer-events-auto [@media(hover:hover)]:focus-visible:opacity-100">
            <ChevronsRight className="size-4" aria-hidden="true" />
          </Button>

          {document.links.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No links saved to this page yet.
            </p>
          )}
          <ul className="max-h-64 space-y-2 overflow-y-auto p-0.5">
            {document.links.map((link) => {
              const { origin, hostname } = new URL(link.url);
              const label = link.title || hostname;
              return (
                <li key={link.id} className="flex items-center rounded-md border border-border bg-card pr-1 text-card-foreground shadow-sm">
                  <a href={link.url} target="_blank" rel="noopener noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
                    <LinkFavicon origin={origin} open={open} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{link.url}</span>
                    </span>
                    <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {!document.isArchived && (
                    <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
                      aria-label={`Remove ${label}`}
                      onClick={() => void vault.removeLink({ id: document._id, linkId: link.id }).catch(notifyVaultError)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {!document.isArchived && (
            <div className="mt-2 rounded-md border border-border bg-card text-card-foreground shadow-sm">
              <Button ref={addButton} type="button" variant="ghost"
                className="h-auto min-h-14 w-full flex-col gap-1 py-2 text-xs text-muted-foreground"
                aria-expanded={showForm} aria-controls="space-link-form"
                onClick={() => setShowForm((visible) => !visible)}>
                <Plus className="size-4" aria-hidden="true" />
                Add new link
              </Button>
              <form id="space-link-form" onSubmit={addLink} hidden={!showForm}
                className={cn("gap-1.5 px-3 pb-3", showForm && "grid")}>
                <label htmlFor="space-link-url" className="text-xs font-medium">Link URL</label>
                <Input ref={urlInput} id="space-link-url" type="url" placeholder="https://example.com" value={url}
                  onChange={(event) => setUrl(event.target.value)} required maxLength={4096}
                  aria-describedby={error ? "space-link-error" : undefined} />
                <label htmlFor="space-link-title" className="text-xs font-medium">Label (optional)</label>
                <Input id="space-link-title" placeholder="Project reference" value={title}
                  onChange={(event) => setTitle(event.target.value)} maxLength={120} />
                {error && <p id="space-link-error" role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
                <Button type="submit" size="sm" variant="outline" className="mt-1 justify-self-start" disabled={saving}>
                  <Plus className="mr-1 size-4" aria-hidden="true" />
                  {saving ? "Saving…" : "Add link"}
                </Button>
              </form>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
