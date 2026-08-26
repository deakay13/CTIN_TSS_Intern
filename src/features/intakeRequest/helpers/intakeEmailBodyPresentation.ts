import { formatSupportText } from "@features/supportCore";

const FORWARDED_MESSAGE_MARKER = /^\s*(?:-{2,}\s*)?(?:original message|forwarded message|begin forwarded message)\s*(?:-{2,})?\s*:?\s*$/i;

const hasQuotedEmailHeaders = (lines: readonly string[], fromIndex: number): boolean => {
  if (!/^\s*from\s*:/i.test(lines[fromIndex])) return false;

  const headerWindow = lines.slice(fromIndex + 1, fromIndex + 8).join("\n");
  return /^\s*(?:sent|to|cc|bcc|subject|date)\s*:/im.test(headerWindow);
};

/**
 * Returns the message that belongs to the current Intake event. Outlook may
 * provide a reply/forward conversation in BodyOriginal; quoted messages are
 * retained in BodyOriginal for audit, but must not become this Intake's
 * display content.
 */
export const formatCurrentIntakeEmailBody = (raw?: unknown, subject?: unknown): string => {
  const normalized = formatSupportText(raw);
  if (!normalized) return "";

  // For a forwarded request, the quoted message is part of the email the
  // sender submitted; keep it so the actual incident is not lost.
  if (/^\s*(?:fw|fwd)\s*:/i.test(String(subject || ""))) return normalized;

  const lines = normalized.split("\n");
  const quotedStart = lines.findIndex((line, index) => (
    index > 0 && (
      FORWARDED_MESSAGE_MARKER.test(line)
      || hasQuotedEmailHeaders(lines, index)
    )
  ));

  return (quotedStart >= 0 ? lines.slice(0, quotedStart) : lines).join("\n").trim();
};
