"use client";

import { Check, ExternalLink, Globe, Link2, Palette, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocalDocument } from "@/lib/local-vault";
import { linkColorSchema, type LinkColor } from "@/lib/space-links";
import { cn } from "@/lib/utils";

const linkColors = {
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

function LinkColorChoices({ color, disabled, onSelect }: {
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

function LinkFavicon({ origin }: { origin?: string }) {
  const [status, setStatus] = useState<"loading" | "loaded" | "unavailable">("loading");
  const loaded = origin && status === "loaded";
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground">
      {!loaded && <Globe className="size-5" aria-hidden="true" />}
      {origin && status !== "unavailable" && (
        // eslint-disable-next-line @next/next/no-img-element -- Load the favicon directly from the linked site.
        <img src={`${origin}/favicon.ico`} alt="" width={20} height={20}
          className={cn("absolute", !loaded && "opacity-0")}
          loading="lazy" referrerPolicy="no-referrer" onLoad={() => setStatus("loaded")}
          onError={() => setStatus("unavailable")} />
      )}
    </span>
  );
}

function LinkDraft({ documentId, onDone }: {
  documentId: string;
  onDone: (restoreFocus: boolean) => void;
}) {
  const { vault } = useVault();
  const urlInput = useRef<HTMLInputElement>(null);
  const draft = useRef<HTMLDivElement>(null);
  const savingLink = useRef(false);
  const helpId = useId();
  const errorId = useId();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<LinkColor>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    urlInput.current?.focus();
  }, []);

  async function saveLink() {
    if (savingLink.current || !url.trim()) return;
    savingLink.current = true;
    setSaving(true);
    setError("");
    try {
      await vault.addLink({ id: documentId, url, title, color });
      onDone(Boolean(draft.current?.contains(window.document.activeElement)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the link.");
    } finally {
      savingLink.current = false;
      setSaving(false);
    }
  }

  function cancelDraft() {
    if (!savingLink.current) onDone(true);
  }

  return (
    <div ref={draft} role="group" aria-label="New link" aria-busy={saving}
      className={cn("rounded-md border border-border p-2 text-card-foreground shadow-sm", color ? linkColors[color].card : "bg-card")}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) void saveLink();
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          void saveLink();
        }
        if (event.key === "Escape") {
          event.stopPropagation();
          cancelDraft();
        }
      }}>
      <div className="flex items-center gap-2">
        <LinkFavicon />
        <div className="min-w-0 flex-1">
          <Input aria-label="Link title" placeholder="Link title" value={title}
            className="h-7 border-transparent bg-transparent px-1 font-semibold focus:bg-accent/50 focus-visible:ring-0 focus-visible:ring-offset-0"
            onChange={(event) => setTitle(event.target.value)} maxLength={120} readOnly={saving} />
          <Input ref={urlInput} aria-label="Link URL" type="url" placeholder="https://example.com" value={url}
            className="h-7 border-transparent bg-transparent px-1 md:text-xs focus:bg-accent/50 focus-visible:ring-0 focus-visible:ring-offset-0"
            onChange={(event) => {
              setUrl(event.target.value);
              setError("");
            }} maxLength={4096} readOnly={saving}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${helpId} ${errorId}` : helpId} />
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground"
          aria-label="Cancel link draft" title="Cancel" disabled={saving}
          onPointerDown={(event) => event.preventDefault()}
          onClick={cancelDraft}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <LinkColorChoices color={color} disabled={saving}
        onSelect={(option) => setColor((current) => current === option ? undefined : option)} />
      <span id={helpId} className="sr-only">Press Enter or leave the card to save.</span>
      {error && <p id={errorId} role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}

export function SpaceLinks({ document }: { document: LocalDocument }) {
  const { vault } = useVault();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const restoreOpenerFocus = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreAddFocus = useRef(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [paletteLinkId, setPaletteLinkId] = useState<string>();

  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
    else if (restoreOpenerFocus.current) {
      restoreOpenerFocus.current = false;
      opener.current?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    if (restoreAddFocus.current) {
      restoreAddFocus.current = false;
      if (open) addButton.current?.focus({ preventScroll: true });
    }
  }, [open, draftIds]);

  function removeDraft(id: string, restoreFocus: boolean) {
    if (restoreFocus) restoreAddFocus.current = true;
    setDraftIds((ids) => ids.filter((draftId) => draftId !== id));
  }

  function closePanel() {
    restoreOpenerFocus.current = true;
    setPaletteLinkId(undefined);
    setOpen(false);
  }

  return (
    <div className="relative shrink-0">
      {!open && (
        <Button ref={opener} type="button" variant="ghost" size="icon"
          className="peer group/opener absolute right-0 top-3 z-20 h-11 w-11 justify-start rounded-none p-0 hover:bg-transparent transition-[width] duration-300 ease-out motion-reduce:transition-none md:[@media(hover:hover)]:hover:w-[3.75rem]"
          aria-label="Space links" aria-controls="space-links" aria-expanded={false}
          onClick={() => setOpen(true)}>
          <span className="flex size-11 shrink-0 origin-top-right items-center justify-center rounded-l-xl border-2 border-r-0 border-dashed border-muted-foreground/50 bg-background transition-transform duration-300 ease-out dark:bg-[#1f1f1f] motion-reduce:transition-none md:motion-safe:[@media(hover:hover)]:group-hover/opener:rotate-[-3deg]">
            <Link2 className="size-5" aria-hidden="true" />
          </span>
        </Button>
      )}
      <div className={cn(
        "grid shrink-0 overflow-hidden transition-[grid-template-rows,width,margin-left] duration-300 ease-out motion-reduce:transition-none md:grid-rows-[1fr] md:justify-end",
        open ? "grid-rows-[1fr] md:w-[22.25rem]" : "grid-rows-[0fr] md:w-0 md:[@media(hover:hover)]:peer-hover:-ml-4 md:[@media(hover:hover)]:peer-hover:w-4 md:[@media(hover:hover)]:peer-hover:[--links-peek:1rem] md:motion-safe:[@media(hover:hover)]:peer-hover:[--links-tilt:-3deg]",
      )}>
        <div className="min-h-0 overflow-hidden pl-11 md:w-[22.25rem]">
          <aside
            id="space-links"
            ref={panel}
            aria-label="Space links"
            tabIndex={-1}
            inert={!open}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closePanel();
              }
            }}
            className={cn(
              "relative my-3 min-h-64 origin-top-left rounded-bl-lg border-2 border-r-0 border-dashed border-muted-foreground/50 p-3 text-foreground shadow-md outline-none transition-transform duration-300 ease-out motion-reduce:transition-none",
              open ? "translate-x-0" : "translate-x-[calc(100%_-_var(--links-peek,0px))] rotate-[var(--links-tilt,0deg)]",
            )}
          >
            <Button type="button" variant="outline" size="icon" onClick={closePanel}
              aria-label="Collapse space links"
              className="absolute -left-11 -top-0.5 h-11 w-[46px] rounded-l-xl rounded-r-none border-2 border-r-0 border-dashed border-muted-foreground/50 bg-background dark:bg-[#1f1f1f]">
              <Link2 className="size-5" aria-hidden="true" />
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
                  <li key={link.id} className={cn("flex flex-wrap items-center rounded-md border border-border pr-1 text-card-foreground shadow-sm", link.color ? linkColors[link.color].card : "bg-card")}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer"
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
                      <LinkFavicon origin={open ? origin : undefined} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{label}</span>
                        <span className="block truncate text-xs text-muted-foreground">{link.url}</span>
                      </span>
                      <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    {!document.isArchived && (
                      <>
                        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
                          aria-label={`Change color for ${label}`} aria-expanded={paletteLinkId === link.id}
                          onClick={() => setPaletteLinkId((current) => current === link.id ? undefined : link.id)}>
                          <Palette className="size-4" aria-hidden="true" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
                          aria-label={`Remove ${label}`}
                          onClick={() => void vault.removeLink({ id: document._id, linkId: link.id }).catch(notifyVaultError)}>
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                        {paletteLinkId === link.id && (
                          <div className="basis-full">
                            <LinkColorChoices color={link.color}
                              onSelect={(color) => void vault.toggleLinkColor({ id: document._id, linkId: link.id, color }).catch(notifyVaultError)} />
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {!document.isArchived && (
              <div className="mt-2 space-y-2">
                {draftIds.map((id) => (
                  <LinkDraft key={id} documentId={document._id}
                    onDone={(restoreFocus) => removeDraft(id, restoreFocus)} />
                ))}
                <div className="rounded-md border border-border bg-card text-card-foreground shadow-sm">
                  <Button ref={addButton} type="button" variant="ghost"
                    className="min-h-14 w-full gap-1.5 text-xs text-muted-foreground"
                    onClick={() => {
                      const id = crypto.randomUUID();
                      setDraftIds((ids) => [...ids, id]);
                    }}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add new link
                  </Button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
