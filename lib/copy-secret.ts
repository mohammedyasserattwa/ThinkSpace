import { toast } from "sonner";

export async function copySecret(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("Secret copied");
  } catch {
    toast.error("Could not copy the secret");
  }
}
