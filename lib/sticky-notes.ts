import { z } from "zod";

export const stickyNoteSchema = z.object({
  id: z.string().uuid(),
  text: z.string(),
  x: z.number().finite().nonnegative(),
  y: z.number().finite().nonnegative(),
});

export type StickyNoteData = z.infer<typeof stickyNoteSchema>;
export type StickyPosition = Pick<StickyNoteData, "x" | "y">;

export const STICKY_WIDTH = 240;
export const STICKY_HEIGHT = 208;

export function clampStickyPosition(
  position: StickyPosition,
  bounds: { width: number; height: number },
): StickyPosition {
  return {
    x: Math.max(0, Math.min(position.x, Math.max(0, bounds.width - STICKY_WIDTH))),
    y: Math.max(0, Math.min(position.y, Math.max(0, bounds.height - STICKY_HEIGHT))),
  };
}
