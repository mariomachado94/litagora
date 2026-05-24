export function normalizeCompactText(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}
