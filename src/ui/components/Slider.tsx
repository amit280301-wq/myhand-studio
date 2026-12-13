interface Props {
  label: string;
  value: number;
  onChange(value: number): void;
  min?: number;
  max?: number;
  step?: number;
  format?(value: number): string;
}

export const percent = (value: number): string => `${Math.round(value * 100)}%`;

export function Slider({ label, value, onChange, min = 0, max = 2, step = 0.05, format = percent }: Props) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{format(value)}</output>
    </label>
  );
}
