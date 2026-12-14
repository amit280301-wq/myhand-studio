const isPicture = (type: string): boolean => /^image\/(?:png|jpeg|webp)$/.test(type);

/** The picture in a paste event, if there is one. */
export const pastedImage = (data: DataTransfer | null): File | null => [...(data?.files ?? [])].find(({ type }) => isPicture(type)) ?? null;

/** Whether the page may ask for the clipboard itself. Pasting with the keyboard always works. */
export const canReadClipboard = (): boolean => typeof navigator.clipboard?.read === "function";

/** The picture on the clipboard, or null when there is something else on it. */
export async function readClipboardImage(): Promise<File | null> {
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find(isPicture);
    if (type) return new File([await item.getType(type)], "clipboard", { type });
  }
  return null;
}

/** Copies text, also where the clipboard API is missing or blocked. `host` is where a temporary field may take the focus. */
export async function copyText(text: string, host: HTMLElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const focused = document.activeElement;
    const area = document.createElement("textarea");
    area.value = text;
    area.readOnly = true;
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    host.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (focused instanceof HTMLElement) focused.focus();
    if (!copied) throw new Error("copy failed");
  }
}
