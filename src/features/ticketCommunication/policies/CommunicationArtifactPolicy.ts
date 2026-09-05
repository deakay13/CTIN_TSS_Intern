import { TicketCommunicationError } from "../contracts/TicketCommunicationContracts";

export interface ICommunicationArtifactRules {
  readonly maxFileSizeBytes: number;
  readonly allowedExtensions: readonly string[];
}

export class CommunicationArtifactPolicy {
  public constructor(private readonly rules: ICommunicationArtifactRules = {
    maxFileSizeBytes: 20 * 1024 * 1024,
    allowedExtensions: ["pdf", "txt", "log", "csv", "png", "jpg", "jpeg", "doc", "docx", "xls", "xlsx", "zip"],
  }) {}

  public assertUpload(fileName: string, size: number): void {
    const extension = this.extension(fileName);
    if (!extension || this.rules.allowedExtensions.indexOf(extension) < 0 || size < 0 || size > this.rules.maxFileSizeBytes) {
      throw new TicketCommunicationError("TKT_COMM_ARCHIVE_WARNING", "Tệp đính kèm không đáp ứng chính sách loại hoặc dung lượng.");
    }
  }

  public sanitizeFileName(fileName: string): string {
    const leaf = String(fileName || "").replace(/\\/g, "/").split("/").pop() || "attachment";
    const sanitized = leaf.replace(/[~"#%&*:<>?/\\{|}]+/g, "-").replace(/\.{2,}/g, ".").trim();
    return (sanitized || "attachment").slice(0, 120);
  }

  public buildMessagePath(ticketCode: string, threadKey: string, messageKey: string): string {
    return `ticket/${this.segment(ticketCode)}/thread/${this.segment(threadKey)}/message/${this.segment(messageKey)}`;
  }

  private segment(value: string): string {
    const segment = this.sanitizeFileName(value).replace(/\./g, "-");
    if (!segment || segment === "-" || segment === ".") {
      throw new TicketCommunicationError("TKT_COMM_ARCHIVE_WARNING", "Khóa đường dẫn archive không hợp lệ.");
    }
    return segment;
  }

  private extension(fileName: string): string {
    const parts = fileName.toLowerCase().split(".");
    return parts.length > 1 ? parts.pop() || "" : "";
  }
}
