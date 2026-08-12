const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

/** Converts SharePoint enhanced-rich-text output into safe, readable activity text. */
export const toPlainActivityText = (value?: string): string | undefined => {
  if (!value?.trim()) return undefined;

  const withoutMarkup = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:div|p|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  const decoded = withoutMarkup.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.charAt(0) !== "#") return NAMED_HTML_ENTITIES[code.toLowerCase()] || entity;
      const numeric = code.charAt(1).toLowerCase() === "x"
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(numeric) ? String.fromCharCode(numeric) : entity;
    },
  );

  const normalized = decoded
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return normalized || undefined;
};
