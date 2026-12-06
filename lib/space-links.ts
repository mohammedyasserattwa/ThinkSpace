import { z } from "zod";

const webUrl = z.string().trim().max(4096).transform((value, ctx) => {
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Report malformed URLs with the same message as unsupported schemes.
  }
  ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid HTTP or HTTPS link." });
  return z.NEVER;
});

export const linkColorSchema = z.enum([
  "rose", "peach", "butter", "lime", "mint", "aqua", "sky", "lavender", "pink", "slate",
]);
export type LinkColor = z.infer<typeof linkColorSchema>;

export const spaceLinkSchema = z.object({
  id: z.string().uuid(),
  url: webUrl,
  title: z.string().trim().max(120),
  color: linkColorSchema.optional(),
});

export type SpaceLink = z.infer<typeof spaceLinkSchema>;
