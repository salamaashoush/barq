export function text(value: string | number | boolean | undefined): string {
  return value === undefined ? "" : String(value);
}
