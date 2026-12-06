"use client";

import { Copy, Eye, EyeOff, KeyRound, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { LinkColorChoices, linkColors } from "@/components/space-link-visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copySecret } from "@/lib/copy-secret";
import type { LocalDocument, SpaceSecret } from "@/lib/local-vault";
import type { LinkColor } from "@/lib/space-links";
import { cn } from "@/lib/utils";

function SecretCard({ secret, onRemove }: { secret: SpaceSecret; onRemove?: () => void }) {
  const [revealed, setRevealed] = useState(false);

  return (
    <li className={cn("flex items-center rounded-md border border-border pr-1 text-card-foreground shadow-sm",
      secret.color ? linkColors[secret.color].card : "bg-card")}>
      <button type="button" aria-label={`Copy ${secret.title}`} onClick={() => void copySecret(secret.value)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-2 text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <span className="flex size-9 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground">
          <KeyRound className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{secret.title}</span>
          <span className="block whitespace-pre-wrap break-all font-mono text-xs text-muted-foreground">
            {revealed ? secret.value : "••••••••"}
          </span>
        </span>
        <Copy className="size-4 shrink-0" aria-hidden="true" />
      </button>
      <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
        aria-label={`${revealed ? "Hide" : "Show"} ${secret.title}`}
        onClick={() => setRevealed((value) => !value)}>
        {revealed ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </Button>
      {onRemove && (
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0"
          aria-label={`Remove ${secret.title}`} onClick={onRemove}>
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}

function SecretDraft({ documentId, onDone }: {
  documentId: string; onDone: (restoreFocus: boolean) => void;
}) {
  const { vault } = useVault();
  const card = useRef<HTMLDivElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [color, setColor] = useState<LinkColor>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    titleInput.current?.focus();
  }, []);

  async function saveSecret() {
    if (pending.current || !title.trim() || !value) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await vault.addSecret({ id: documentId, title, value, color });
      onDone(Boolean(card.current?.contains(window.document.activeElement)));
    } catch {
      setError("Could not save the secret. Try again.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function cancel() {
    if (!pending.current) onDone(true);
  }

  return (
    <div ref={card} role="group" aria-label="New secret" aria-busy={saving}
      className={cn("rounded-md border border-border p-2 text-card-foreground shadow-sm", color ? linkColors[color].card : "bg-card")}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) void saveSecret();
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
          event.preventDefault();
          void saveSecret();
        }
        if (event.key === "Escape") {
          event.stopPropagation();
          cancel();
        }
      }}>
      <div className="flex items-center gap-2">
        <KeyRound className="ml-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <Input ref={titleInput} aria-label="Secret title" placeholder="Secret title" value={title}
            className="h-7 border-transparent bg-transparent px-1 font-semibold focus:bg-accent/50 focus-visible:ring-0 focus-visible:ring-offset-0"
            onChange={(event) => setTitle(event.target.value)} maxLength={120} readOnly={saving} />
          <Input aria-label="Secret value" type="password" autoComplete="new-password" placeholder="Password or secret"
            className="h-7 border-transparent bg-transparent px-1 md:text-xs focus:bg-accent/50 focus-visible:ring-0 focus-visible:ring-offset-0"
            value={value} onChange={(event) => setValue(event.target.value)} maxLength={16384} readOnly={saving} />
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground"
          aria-label="Cancel secret draft" disabled={saving}
          onPointerDown={(event) => event.preventDefault()} onClick={cancel}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <LinkColorChoices color={color} disabled={saving}
        onSelect={(option) => setColor((current) => current === option ? undefined : option)} />
      <p className="px-2 text-xs text-muted-foreground">Press Enter or leave the card to save.</p>
      {error && <p role="alert" className="px-2 text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}

export function SpaceSecrets({ document }: { document: LocalDocument }) {
  const { vault } = useVault();
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);

  useEffect(() => {
    if (restoreFocus.current) {
      restoreFocus.current = false;
      addButton.current?.focus({ preventScroll: true });
    }
  }, [draftIds]);

  return (
    <>
      {document.secrets.length === 0 && <p className="text-xs text-muted-foreground">No secrets saved to this page yet.</p>}
      <ul className="max-h-64 space-y-2 overflow-y-auto p-0.5">
        {document.secrets.map((secret) => (
          <SecretCard key={secret.id} secret={secret} onRemove={document.isArchived ? undefined : () => {
            void vault.removeSecret({ id: document._id, secretId: secret.id }).catch(notifyVaultError);
          }} />
        ))}
      </ul>
      {!document.isArchived && (
        <div className="mt-2 space-y-2">
          {draftIds.map((id) => (
            <SecretDraft key={id} documentId={document._id} onDone={(focus) => {
              if (focus) restoreFocus.current = true;
              setDraftIds((ids) => ids.filter((draftId) => draftId !== id));
            }} />
          ))}
          <Button ref={addButton} type="button" variant="ghost"
            className="min-h-14 w-full gap-1.5 rounded-md border border-border bg-card text-xs text-muted-foreground shadow-sm"
            onClick={() => {
              const id = crypto.randomUUID();
              setDraftIds((ids) => [...ids, id]);
            }}>
            <Plus className="size-4" aria-hidden="true" />
            Add new secret
          </Button>
        </div>
      )}
    </>
  );
}
