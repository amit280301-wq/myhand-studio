/** Checks for data from files. Each returns the value or throws an error that names the place. */

export type Fields = Record<string, unknown>;

export function object(value: unknown, path: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${path}: expected an object`);
  return value as Fields;
}

export function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path}: expected a list`);
  return value;
}

export function string(value: unknown, path: string): string {
  if (typeof value !== "string" || value === "") throw new Error(`${path}: expected text`);
  return value;
}

/** The bound rejects values that would break rendering; real glyphs stay under 10. */
export function number(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e6) {
    throw new Error(`${path}: expected a number`);
  }
  return value;
}

export function date(value: unknown, path: string): string {
  const text = string(value, path);
  if (Number.isNaN(Date.parse(text))) throw new Error(`${path}: expected a date`);
  return text;
}

export function between(value: unknown, min: number, max: number, path: string): number {
  const result = number(value, path);
  if (result < min || result > max) throw new Error(`${path}: must be between ${min} and ${max}`);
  return result;
}

export function boolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${path}: expected true or false`);
  return value;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  const found = allowed.find((option) => option === value);
  if (found === undefined) throw new Error(`${path}: unknown value`);
  return found;
}
