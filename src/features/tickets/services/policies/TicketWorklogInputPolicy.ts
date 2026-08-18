import type { IWorklogAttachmentInput, IWorklogLink } from "../../contracts/ITicketContracts";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = /\.(7z|csv|doc|docx|gif|jpg|jpeg|log|pdf|png|ppt|pptx|txt|xls|xlsx|zip)$/i;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf", "application/zip", "application/x-7z-compressed", "text/csv", "text/plain", "text/log",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/gif", "image/jpeg", "image/png",
]);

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
    if (!attachment || typeof attachment.name !== "string" || !attachment.file) return false;
    const name = attachment.name.trim();
    const intrinsicSize = attachment.file instanceof ArrayBuffer
      ? attachment.file.byteLength
      : typeof Blob !== "undefined" && attachment.file instanceof Blob
        ? attachment.file.size
        : undefined;
    const size = attachment.size ?? intrinsicSize;
    const contentType = attachment.contentType?.trim().toLowerCase();
    return Boolean(name)
      && name.length <= 255
      && !/[\\/]/.test(name)
      && ALLOWED_EXTENSIONS.test(name)
      && size <= MAX_ATTACHMENT_BYTES
      && (!contentType || ALLOWED_MIME_TYPES.has(contentType));
  });
