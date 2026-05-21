function stripAccents(str: string): string {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizeText(value?: string): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

export function formatProjectPerson(value?: string): string | undefined {
  const normalized = normalizeText(value);
  if (!normalized) return undefined;

  const noEmail = normalized.replace(/@ctin\.vn$/i, "");
  return stripAccents(noEmail).toUpperCase();
}
