const decodeHtmlEntities = (value: string): string => value.replace(
  /&(#x[\da-f]+|#\d+|[a-z][a-z0-9]+);/gi,
  (match: string, entity: string): string => {
    const normalizedEntity = entity.toLowerCase();
    if (normalizedEntity === "amp") return "&";
    if (normalizedEntity === "apos") return "'";
    if (normalizedEntity === "gt") return ">";
    if (normalizedEntity === "lt") return "<";
    if (normalizedEntity === "nbsp" || normalizedEntity === "ensp" || normalizedEntity === "emsp") return " ";
    if (normalizedEntity === "quot") return '"';

    if (normalizedEntity.startsWith("#x")) {
      const code = parseInt(normalizedEntity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : match;
    }
    if (normalizedEntity.startsWith("#")) {
      const code = Number(normalizedEntity.slice(1));
      return Number.isFinite(code) ? String.fromCharCode(code) : match;
    }
    return match;
  },
);

const decodeRepeatedHtmlEntities = (value: string): string => {
  let decoded = value;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const next = decodeHtmlEntities(decoded);
    if (next === decoded) return next;
    decoded = next;
  }
  return decoded;
};

/**
 * Converts SharePoint/email rich text into safe display text while preserving
 * meaningful line breaks. The result is rendered as text, never as HTML.
 */
export const formatSupportText = (raw?: unknown): string => {
  if (raw === null || raw === undefined) return "";

  let text = decodeRepeatedHtmlEntities(String(raw));
  text = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(head|style|script)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote|pre|table|ul|ol)>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  return decodeRepeatedHtmlEntities(text)
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export const formatSupportContact = (
  name?: unknown,
  email?: unknown,
  emptyLabel = "Chưa xác định",
): string => {
  const displayName = formatSupportText(name);
  const displayEmail = email === null || email === undefined ? "" : String(email).trim();
  if (displayName && displayEmail) return `${displayName} (${displayEmail})`;
  return displayName || displayEmail || emptyLabel;
};
