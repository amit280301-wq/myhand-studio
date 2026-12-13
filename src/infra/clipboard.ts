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
