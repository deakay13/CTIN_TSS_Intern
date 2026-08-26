export const TICKET_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export const TICKET_ATTACHMENT_ACCEPT = ".7z,.csv,.doc,.docx,.gif,.jpg,.jpeg,.log,.pdf,.png,.ppt,.pptx,.txt,.xls,.xlsx,.zip";

const TICKET_ATTACHMENT_NAME = /^(?!.*[\\/]).{1,255}\.(7z|csv|doc|docx|gif|jpg|jpeg|log|pdf|png|ppt|pptx|txt|xls|xlsx|zip)$/i;

const TICKET_ATTACHMENT_MIME_TYPES = new Set([
  "application/pdf", "application/zip", "application/x-7z-compressed", "text/csv", "text/plain", "text/log",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/gif", "image/jpeg", "image/png",
]);

export type TicketAttachmentValidationCode =
  | "MissingFile"
  | "InvalidName"
  | "InvalidExtension"
  | "TooLarge"
  | "InvalidMimeType";

export interface ITicketAttachmentValidationInput {
  readonly name: string;
  readonly file?: Blob | ArrayBuffer;
  readonly size?: number;
  readonly contentType?: string;
}

const getIntrinsicSize = (file?: Blob | ArrayBuffer): number | undefined => {
  if (file instanceof ArrayBuffer) return file.byteLength;
  if (typeof Blob !== "undefined" && file instanceof Blob) return file.size;
  return undefined;
};

export const validateTicketAttachment = (
  input: ITicketAttachmentValidationInput,
): TicketAttachmentValidationCode | undefined => {
  if (!input.file) return "MissingFile";

  const name = input.name.trim();
  if (!name || name.length > 255 || /[\\/]/.test(name)) return "InvalidName";
  if (!TICKET_ATTACHMENT_NAME.test(name)) return "InvalidExtension";

  const size = input.size ?? getIntrinsicSize(input.file);
  if (size === undefined || size > TICKET_ATTACHMENT_MAX_BYTES) return "TooLarge";

  const contentType = input.contentType?.trim().toLowerCase();
  if (contentType && !TICKET_ATTACHMENT_MIME_TYPES.has(contentType)) return "InvalidMimeType";

  return undefined;
};

export const ticketAttachmentValidationMessage = (
  code: TicketAttachmentValidationCode,
): string => {
  switch (code) {
    case "MissingFile":
      return "chưa có nội dung file để tải lên";
    case "InvalidName":
      return "tên file không hợp lệ hoặc dài quá 255 ký tự";
    case "InvalidExtension":
      return "định dạng file không được hỗ trợ";
    case "TooLarge":
      return "kích thước vượt quá giới hạn 10 MB";
    case "InvalidMimeType":
      return "loại nội dung file không được hỗ trợ";
    default:
      return "không hợp lệ";
  }
};

