const FORMATTERS = new Map<string, Intl.NumberFormat>();
const MAX_FORMATTERS = 64;

/** Cached `Intl.NumberFormat` lookup keyed by `locale` and a format descriptor. */
export function cachedNumberFormat(
  locale: string,
  key: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const full = `${locale}\0${key}`;
  let formatter = FORMATTERS.get(full);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(locale, options);
    if (FORMATTERS.size < MAX_FORMATTERS) FORMATTERS.set(full, formatter);
  }
  return formatter;
}
