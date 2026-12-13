interface Props {
  label: string;
  accept: string;
  disabled?: boolean;
  onFile(file: File): void;
}

export const IMAGE_OR_PDF = "image/png,image/jpeg,image/webp,application/pdf,.pdf";

export function FileButton({ label, accept, disabled, onFile }: Props) {
  return (
    <label className="file-button" aria-disabled={disabled}>
      {label}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Choosing the same file again must fire another change.
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
