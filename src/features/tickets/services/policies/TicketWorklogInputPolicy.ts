import type { IWorklogAttachmentInput, IWorklogLink } from "../../contracts/ITicketContracts";
import { validateTicketAttachment } from "./TicketAttachmentPolicy";

const isAllowedUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
};

export const normalizeWorklogLinks = (links?: readonly IWorklogLink[]): readonly IWorklogLink[] =>
  (links || [])
    .filter((link): link is IWorklogLink => Boolean(link && typeof link.url === "string"))
    .map((link) => ({ url: link.url.trim(), label: typeof link.label === "string" ? link.label.trim() || undefined : undefined }))
    .filter((link) => isAllowedUrl(link.url));

export const validWorklogAttachments = (attachments?: readonly IWorklogAttachmentInput[]): readonly IWorklogAttachmentInput[] =>
  (attachments || []).filter((attachment): attachment is IWorklogAttachmentInput => {
    if (!attachment || typeof attachment.name !== "string") return false;
    return !validateTicketAttachment({
      name: attachment.name,
      file: attachment.file,
      size: attachment.size,
      contentType: attachment.contentType,
    });
  });
