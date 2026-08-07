import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_INTAKE_ATTACHMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IIntakeAttachment } from "../models/IIntakeRequest";
import type { IIntakeAttachmentRepository } from "../models/IIntakeRepositories";
import { IntakeRequestRepository } from "./IntakeRequestRepository";

export default class IntakeAttachmentRepository extends ListRepository implements IIntakeAttachmentRepository {
  private requestRepo: IntakeRequestRepository;

  public constructor(context: WebPartContext | undefined, requestRepo: IntakeRequestRepository) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
    this.requestRepo = requestRepo;
  }

  public async getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]> {
    if (!this.context || !this.context.spHttpClient) {
      const found = this.requestRepo.getLocalState().find((item) => item.id === intakeId);
      return found?.attachments || [];
    }

    try {
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_ATTACHMENTS_LIST_TITLE, {
        select: ["Id", "IntakeId/Id", "FileUrl", "Image"],
        expand: ["IntakeId"],
        filter: `IntakeId/Id eq ${intakeId}`,
      });

      const items = queryResult.items || [];
      if (items.length === 0) {
        const found = this.requestRepo.getLocalState().find((item) => item.id === intakeId);
        return found?.attachments || [];
      }

      return items.map((item) => {
        const rawUrl = typeof item.FileUrl === "object" ? (item.FileUrl as any)?.Url : String(item.FileUrl || "");
        const rawImageUrl = typeof item.Image === "object" ? (item.Image as any)?.Url : String(item.Image || "");
        
        const descUrl = typeof item.FileUrl === "object" ? (item.FileUrl as any)?.Description : "";
        const descImage = typeof item.Image === "object" ? (item.Image as any)?.Description : "";
        const desc = descUrl || descImage;
        
        const finalFileUrl = rawUrl || rawImageUrl; // Fallback so fileUrl is never empty
        const fileName = desc || finalFileUrl.split("/").pop() || "Attachment";
        return {
          id: Number(item.Id),
          intakeId: Number((item.IntakeId as any)?.Id || item.IntakeId || intakeId),
          fileName,
          fileUrl: finalFileUrl,
          imageUrl: rawImageUrl ? rawImageUrl : undefined,
        };
      });
    } catch {
      const found = this.requestRepo.getLocalState().find((item) => item.id === intakeId);
      return found?.attachments || [];
    }
  }
}
