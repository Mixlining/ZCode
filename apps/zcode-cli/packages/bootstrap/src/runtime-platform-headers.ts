const PRINTABLE_HEADER_VALUE_PATTERN = /^[\x20-\x7e]+$/;

export function normalizePrintableHeaderValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || !PRINTABLE_HEADER_VALUE_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}
