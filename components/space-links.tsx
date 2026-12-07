"use client";

import { ExternalLink, KeyRound, Link2, Palette, Plus, Trash2, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocalDocument } from "@/lib/local-vault";
import type { LinkColor } from "@/lib/space-links";
import { cn } from "@/lib/utils";
import { LinkColorChoices, LinkFavicon, linkColors } from "@/components/space-link-visuals";
import { SpaceSecrets } from "@/components/space-secrets";

const resourceContainer = "h-[clamp(12rem,36dvh,19rem)] rounded-bl-lg border-2 border-r-0 border-dashed border-muted-foreground/50 bg-background text-foreground shadow-md dark:bg-[#1f1f1f]";
const resourceScroll = "min-h-0 overflow-y-auto overscroll-y-contain p-3";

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

function ResourcePanel({ id, name, icon: Icon, open, onOpenChange, children, wideTilt = false, tucked, onHoverChange }: {
  id: string;
  name: string;
  icon: LucideIcon;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  wideTilt?: boolean;
  tucked: boolean;
  onHoverChange: (hovered: boolean) => void;
}) {
  const opener = useRef<HTMLButtonElement>(null);
  const restoreOpenerFocus = useRef(false);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (open) panel.current?.focus({ preventScroll: true });
    else if (restoreOpenerFocus.current) {
      restoreOpenerFocus.current = false;
      opener.current?.focus({ preventScroll: true });
    }
  }, [open]);

  function closePanel() {
    restoreOpenerFocus.current = true;
    onOpenChange(false);
  }

  return (
    <div className={cn("relative min-h-14 shrink-0 md:has-[.peer:hover]:z-30", wideTilt ? "[--resource-tilt:-8deg]" : "[--resource-tilt:-3deg]")}>
      {!open && (
        <Button ref={opener} type="button" variant="ghost" size="icon"
          className="peer group/opener absolute right-0 top-3 z-20 h-11 w-11 justify-end rounded-none p-0 transition-[width] duration-300 ease-out hover:bg-transparent motion-reduce:transition-none md:[@media(hover:hover)]:hover:w-[4.25rem] md:[@media(hover:hover)]:hover:justify-start"
          aria-label={`Space ${name.toLowerCase()}`} aria-controls={id} aria-expanded={false}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") onHoverChange(true);
          }}
          onPointerLeave={() => onHoverChange(false)}
          onClick={() => {
            onHoverChange(false);
            onOpenChange(true);
          }}>
          <span className={cn(
            "flex size-11 shrink-0 origin-top-right items-center justify-center rounded-l-xl border-2 border-r-0 border-dashed border-muted-foreground/50 bg-background transition-[transform,width] duration-300 ease-out dark:bg-[#1f1f1f] motion-reduce:transition-none md:motion-safe:[@media(hover:hover)]:group-hover/opener:rotate-[var(--resource-tilt)]",
            tucked && "md:[@media(hover:hover)]:w-8",
          )}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        </Button>
      )}
      <div className={cn(
        "grid overflow-hidden transition-[grid-template-rows,width] duration-300 ease-out motion-reduce:transition-none md:justify-end md:overflow-visible",
        open ? "grid-rows-[1fr] md:w-[22.25rem]" : "pointer-events-none grid-rows-[0fr] md:w-0 md:grid-rows-[3.5rem] md:[@media(hover:hover)]:peer-hover:[--links-peek:1.5rem] md:motion-safe:[@media(hover:hover)]:peer-hover:[--links-tilt:var(--resource-tilt)]",
      )}>
        <div className="min-h-0 overflow-hidden pl-11 md:w-[22.25rem] md:overflow-visible">
          <section id={id} ref={panel} aria-label={name} tabIndex={-1} inert={!open}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closePanel();
              }
            }}
            className={cn(
              resourceContainer,
              "relative my-3 origin-top-left outline-none transition-transform duration-300 ease-out motion-reduce:transition-none",
              open ? "translate-x-0" : "translate-x-full md:translate-x-[calc(100%_-_var(--links-peek,-0.5rem))] rotate-[var(--links-tilt,0deg)] before:pointer-events-none before:absolute before:-left-0.5 before:top-0 before:h-[42px] before:w-0.5 before:bg-inherit",
            )}>
            <Button type="button" variant="outline" size="icon" onClick={closePanel}
              aria-label={`Collapse space ${name.toLowerCase()}`}
              className={cn("absolute -left-11 -top-0.5 h-11 w-[46px] rounded-l-xl rounded-r-none border-2 border-r-0 border-dashed border-muted-foreground/50 bg-background dark:bg-[#1f1f1f]", !open && "invisible")}>
              <Icon className="size-5" aria-hidden="true" />
            </Button>
            {children}
          </section>
        </div>
      </div>
    </div>
  );
}

export function SpaceLinks({ document }: { document: LocalDocument }) {
  const { vault } = useVault();
  const [linksOpen, setLinksOpen] = useState(false);
  const [secretsOpen, setSecretsOpen] = useState(false);
  const [hovered, setHovered] = useState<"links" | "secrets" | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreAddFocus = useRef(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [paletteLinkId, setPaletteLinkId] = useState<string>();

  useEffect(() => {
    if (restoreAddFocus.current) {
      restoreAddFocus.current = false;
      if (linksOpen) addButton.current?.focus({ preventScroll: true });
    }
  }, [linksOpen, draftIds]);

  function removeDraft(id: string, restoreFocus: boolean) {
    if (restoreFocus) restoreAddFocus.current = true;
    setDraftIds((ids) => ids.filter((draftId) => draftId !== id));
  }

  function updateHover(resource: "links" | "secrets", isHovered: boolean) {
    setHovered((current) => isHovered ? resource : current === resource ? null : current);
  }

  return (
    <div className="flex shrink-0 flex-col md:items-end">
      <ResourcePanel id="space-links" name="Links" icon={Link2} open={linksOpen}
        tucked={hovered === "secrets"} onHoverChange={(active) => updateHover("links", active)} onOpenChange={(open) => {
        if (!open) setPaletteLinkId(undefined);
        setLinksOpen(open);
      }}>
        <div tabIndex={0} className={cn(resourceScroll, "h-full")}>
          {document.links.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No links saved to this page yet.
            </p>
          )}
          <ul className="space-y-2 p-0.5">
            {document.links.map((link) => {
              const { origin, hostname } = new URL(link.url);
              const label = link.title || hostname;
              return (
                <li key={link.id} className={cn("flex flex-wrap items-center rounded-md border border-border pr-1 text-card-foreground shadow-sm", link.color ? linkColors[link.color].card : "bg-card")}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
                    <LinkFavicon origin={linksOpen ? origin : undefined} />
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
        </div>
      </ResourcePanel>
      <ResourcePanel id="space-secrets" name="Secrets" icon={KeyRound} open={secretsOpen}
        tucked={hovered === "links"} onHoverChange={(active) => updateHover("secrets", active)}
        onOpenChange={setSecretsOpen} wideTilt>
        <div className="flex h-full flex-col">
          <h2 className="shrink-0 px-3 pt-3 text-sm font-semibold">Secrets</h2>
          <div tabIndex={0} className={cn(resourceScroll, "flex-1")}>
            {secretsOpen && <SpaceSecrets document={document} />}
          </div>
        </div>
      </ResourcePanel>
    </div>
  );
}
