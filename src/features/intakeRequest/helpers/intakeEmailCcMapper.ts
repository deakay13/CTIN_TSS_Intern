import { formatSupportText } from "@features/supportCore";

/** Reads a canonical recipient JSON array without guessing addresses from email bodies. */
export const readIntakeEmailRecipients = (raw: unknown): readonly string[] | undefined => {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const items: unknown = JSON.parse(formatSupportText(raw));
    if (!Array.isArray(items)) return undefined;
    const recipients: string[] = [];
    for (const item of items) {
      const email: unknown = typeof item === "string"
        ? item
        : item && typeof item === "object"
          ? (item as Record<string, unknown>).email || (item as Record<string, unknown>).address
          : undefined;
      if (typeof email !== "string" || !email.trim()) return undefined;
      recipients.push(email.trim());
    }
    return recipients;
  } catch {
    return undefined;
  }
};

export const readIntakeEmailCc = readIntakeEmailRecipients;
