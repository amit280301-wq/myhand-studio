interface Props {
  label: string;
  accept: string;
  disabled?: boolean;
  /** Lets the user choose several files at once; they arrive in `onFiles`. */
  multiple?: boolean;
  onFile?(file: File): void;
  onFiles?(files: File[]): void;
}

export const IMAGE = "image/png,image/jpeg,image/webp";
export const PDF = "application/pdf,.pdf";
export const IMAGE_OR_PDF = `${IMAGE},${PDF}`;

export function FileButton({ label, accept, disabled, multiple, onFile, onFiles }: Props) {
  return (
    <label className="file-button" aria-disabled={disabled}>
      {label}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Choosing the same file again must fire another change.
          e.target.value = "";
          if (files.length === 0) return;
          if (onFiles) onFiles(files);
          else onFile?.(files[0]!);
        }}
      />
    </label>
  );
}
