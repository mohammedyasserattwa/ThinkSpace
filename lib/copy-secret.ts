import { toast } from "sonner";

function copyWithSelection(value: string) {
  const focused = document.activeElement;
  const selection = window.getSelection();
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange())
    : [];
  const field = document.createElement("textarea");
  // Select a placeholder and supply the real value only to the copy event.
  field.value = " ";
  field.readOnly = true;
  field.tabIndex = -1;
  field.setAttribute("aria-hidden", "true");
  field.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;";

  let handled = false;
  field.addEventListener("copy", (event) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/plain", value);
    event.preventDefault();
    handled = true;
  });

  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    return document.execCommand("copy") && handled;
  } finally {
    field.remove();
    if (ranges.length && selection) {
      selection.removeAllRanges();
      for (const range of ranges) selection.addRange(range);
    }
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

export async function copySecret(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    try {
      if (!copyWithSelection(value)) throw new Error("Clipboard unavailable");
    } catch {
      toast.error("Could not copy the secret. Open ThinkSpace in a browser tab and try again.");
      return;
    }
  }
  toast.success("Secret copied");
}
