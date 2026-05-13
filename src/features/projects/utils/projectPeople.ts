function normalizeText(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function formatProjectPerson(value?: string): string | undefined {
  const normalized = normalizeText(value);
  if (!normalized) return undefined;

  return normalized.replace(/@ctin\.vn$/i, "").toUpperCase();
}
