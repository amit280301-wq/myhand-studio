import { useState } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(value: number): void;
}

/** A number that is only passed on when valid, so half-typed values never reach the layout. */
export function NumberField({ label, value, min, max, step = 1, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const change = (text: string): void => {
    setDraft(text);
    const number = Number(text);
    if (text.trim() !== "" && number >= min && number <= max) onChange(number);
  };
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={draft ?? +value.toFixed(1)}
        onChange={(e) => change(e.target.value)}
        onBlur={() => setDraft(null)}
      />
    </label>
  );
}
