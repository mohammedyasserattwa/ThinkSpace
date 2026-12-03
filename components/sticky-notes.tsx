"use client";

import {
  useEffect, useId, useRef, useState,
  type KeyboardEvent, type PointerEvent, type RefObject,
} from "react";
import { GripHorizontal, Trash2 } from "lucide-react";
import { ConfirmModal } from "@/components/modals/confirm-modal";
import { notifyVaultError, useVault } from "@/components/providers/local-vault-provider";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  clampStickyPosition, STICKY_HEIGHT, STICKY_WIDTH,
  type StickyNoteData, type StickyPosition,
} from "@/lib/sticky-notes";

interface StickyNotesProps {
  documentId: string;
  notes: StickyNoteData[];
  surfaceRef: RefObject<HTMLDivElement | null>;
  focusId?: string;
  readOnly: boolean;
}

interface StickyCardProps extends Omit<StickyNotesProps, "notes" | "focusId"> {
  note: StickyNoteData;
  index: number;
  bounds: { width: number; height: number };
  instructionsId: string;
  autoFocus: boolean;
  zIndex: number;
  onActivate: () => void;
}

const StickyCard = ({
  documentId, note, index, surfaceRef, bounds, instructionsId, autoFocus,
  readOnly, zIndex, onActivate,
}: StickyCardProps) => {
  const { vault } = useVault();
  const [text, setText] = useState(note.text);
  const [draftPosition, setDraftPosition] = useState<StickyPosition | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(0);
  const drag = useRef<{
    pointerId: number;
    offset: StickyPosition;
    start: StickyPosition;
    position: StickyPosition;
  } | null>(null);
  const position = clampStickyPosition(draftPosition ?? note, bounds);

  useEffect(() => {
    if (autoFocus && !readOnly) textareaRef.current?.focus();
  }, [autoFocus, readOnly]);

  useEffect(() => {
    if (readOnly) {
      drag.current = null;
      revision.current++;
      setDraftPosition(null);
    }
  }, [readOnly]);

  const savePosition = async (next: StickyPosition) => {
    const currentRevision = ++revision.current;
    setDraftPosition(next);
    try {
      await vault.updateStickyNote({ id: documentId, stickyId: note.id, ...next });
    } catch (error) {
      notifyVaultError(error);
    } finally {
      if (revision.current === currentRevision) setDraftPosition(null);
    }
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (readOnly || !event.isPrimary || event.button !== 0 || !surfaceRef.current) return;
    event.preventDefault();
    event.currentTarget.focus();
    const rect = surfaceRef.current.getBoundingClientRect();
    revision.current++;
    drag.current = {
      pointerId: event.pointerId,
      offset: { x: event.clientX - rect.left - position.x, y: event.clientY - rect.top - position.y },
      start: position,
      position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraftPosition(position);
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId || !surfaceRef.current) return;
    const rect = surfaceRef.current.getBoundingClientRect();
    const next = clampStickyPosition({
      x: event.clientX - rect.left - drag.current.offset.x,
      y: event.clientY - rect.top - drag.current.offset.y,
    }, { width: rect.width, height: rect.height });
    drag.current.position = next;
    setDraftPosition(next);
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (current.position.x !== current.start.x || current.position.y !== current.start.y) {
      void savePosition(current.position);
    } else {
      setDraftPosition(null);
    }
  };

  const cancelDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    revision.current++;
    setDraftPosition(null);
  };

  const moveWithKeyboard = (event: KeyboardEvent<HTMLButtonElement>) => {
    const directions: Record<string, StickyPosition> = {
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[event.key];
    if (readOnly || !direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 50 : 10;
    void savePosition(clampStickyPosition({
      x: position.x + direction.x * step,
      y: position.y + direction.y * step,
    }, bounds));
  };

  return (
    <div role="group" aria-label={`Sticky note ${index + 1}`}
      className="pointer-events-auto absolute flex flex-col rounded-md border border-yellow-400 bg-yellow-100 text-neutral-900 shadow-lg"
      style={{
        width: STICKY_WIDTH, maxWidth: "100%", height: STICKY_HEIGHT,
        transform: `translate(${position.x}px, ${position.y}px)`, zIndex,
      }}
      onPointerDownCapture={onActivate} onFocusCapture={onActivate}
    >
      <div className="flex items-center border-b border-yellow-300">
        <button type="button" aria-label={`Move sticky note ${index + 1}`}
          aria-describedby={instructionsId} disabled={readOnly}
          className="flex min-w-0 flex-1 touch-none items-center gap-2 rounded-tl-md px-3 py-2 text-xs font-medium cursor-grab active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-neutral-900 disabled:cursor-default"
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onKeyDown={moveWithKeyboard}
        >
          <GripHorizontal className="h-4 w-4" aria-hidden="true" />
          Sticky note
        </button>
        <ConfirmModal onConfirm={() => {
          void vault.removeStickyNote({ id: documentId, stickyId: note.id }).catch(notifyVaultError);
        }}>
          <Button type="button" size="icon" variant="ghost" disabled={readOnly}
            className="h-8 w-8 mr-1 hover:bg-yellow-200" aria-label={`Delete sticky note ${index + 1}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </ConfirmModal>
      </div>
      <Textarea ref={textareaRef} value={text} readOnly={readOnly}
        aria-label={`Sticky note ${index + 1} text`} placeholder="Write a sticky note..."
        className="min-h-0 flex-1 resize-none rounded-t-none border-0 bg-transparent text-neutral-900 placeholder:text-neutral-600 focus-visible:ring-inset focus-visible:ring-neutral-700 focus-visible:ring-offset-0"
        onChange={(event) => {
          setText(event.target.value);
          void vault.updateStickyNote({
            id: documentId, stickyId: note.id, text: event.target.value,
          }).catch(notifyVaultError);
        }}
      />
    </div>
  );
};

export const StickyNotes = ({ notes, surfaceRef, ...props }: StickyNotesProps) => {
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [activeId, setActiveId] = useState<string>();
  const instructionsId = useId();

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const measure = () => setBounds({ width: surface.clientWidth, height: surface.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surfaceRef]);

  return (
    <section aria-label="Sticky notes" className="pointer-events-none absolute inset-0 z-10">
      <p id={instructionsId} className="sr-only">
        Drag the handle to move a sticky note. With the handle focused, use arrow keys
        to move 10 pixels, or Shift and arrow keys to move 50 pixels.
      </p>
      {notes.map((note, index) => (
        <StickyCard key={note.id} {...props} note={note} index={index} bounds={bounds}
          surfaceRef={surfaceRef} instructionsId={instructionsId}
          autoFocus={props.focusId === note.id}
          zIndex={activeId === note.id ? notes.length + 1 : index + 1}
          onActivate={() => setActiveId(note.id)} />
      ))}
    </section>
  );
};
