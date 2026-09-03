import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_RMA_CASES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { ISharePointAttachment } from "@core/models";

import type { IRmaAttachmentRepository } from "../../contracts/IRmaRepositories";
import { RmaDomainError } from "../../domain/RmaErrors";
import type { IRmaEvidenceAttachment } from "../../domain/RmaTypes";

export class SharePointRmaAttachmentRepository extends ListRepository implements IRmaAttachmentRepository {
  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async list(rmaCaseId: number): Promise<readonly IRmaEvidenceAttachment[]> {
    const attachments = await this.getAttachments(this.listTitle(), rmaCaseId);
    return attachments.map(this.mapEvidenceAttachment);
  }

  public async ensureUpload(input: {
    readonly rmaCaseId: number;
    readonly operationKey: string;
    readonly fileName: string;
    readonly content: Blob | ArrayBuffer;
  }): Promise<IRmaEvidenceAttachment> {
    const storedName = `${this.operationFragment(input.operationKey)}_${this.sanitizeVisibleFileName(input.fileName)}`;
    const existing = await this.getAttachments(this.listTitle(), input.rmaCaseId);
    const match = existing.find((item) => item.fileName === storedName);
    if (match) return this.mapEvidenceAttachment(match);

    const uploaded = await this.uploadAttachment(
      this.listTitle(),
      input.rmaCaseId,
      storedName,
      input.content,
    );
    return this.mapEvidenceAttachment(uploaded);
  }

  private mapEvidenceAttachment = (item: ISharePointAttachment): IRmaEvidenceAttachment => ({
    name: item.fileName,
    url: item.absoluteUrl,
    size: item.length,
    uniqueId: item.uniqueId,
  });

  private operationFragment(operationKey: string): string {
    const compact = operationKey.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
    if (compact.length >= 8) return compact.slice(0, 8);
    let hash = 0;
    for (let index = 0; index < operationKey.length; index += 1) {
      hash = ((hash << 5) - hash + operationKey.charCodeAt(index)) | 0;
    }
    return Math.abs(hash).toString(36).padStart(8, "0").slice(0, 8);
  }

  private sanitizeVisibleFileName(fileName: string): string {
    const leaf = fileName.replace(/\\/g, "/").split("/").pop() || "evidence";
    const sanitized = leaf.replace(/[~"#%&*:<>?/\\{|}]/g, "-").replace(/\s+/g, " ").trim();
    return (sanitized || "evidence").slice(0, 180);
  }

  private listTitle(): string {
    if (!ENV_TSS_RMA_CASES_LIST_TITLE) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Chưa cấu hình danh sách hồ sơ RMA.");
    }
    return ENV_TSS_RMA_CASES_LIST_TITLE;
  }
}
