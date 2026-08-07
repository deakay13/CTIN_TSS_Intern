import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IIntakeAttachment } from "../models/IIntakeRequest";
import { SPHttpClient } from "@microsoft/sp-http";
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
      const siteUrl = ENV_TSS_TARGET_SITE_URL || this.context.pageContext.web.absoluteUrl;
      const endpoint = `${siteUrl}/_api/web/lists/getByTitle('${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}')/items(${intakeId})/AttachmentFiles`;
      
      const response = await this.context.spHttpClient.get(endpoint, SPHttpClient.configurations.v1);
      if (!response.ok) {
        throw new Error(`Failed to fetch attachments for intake ${intakeId}`);
      }

      const json = await response.json();
      const items = json.value || json.items || [];
      
      if (items.length === 0) {
        const found = this.requestRepo.getLocalState().find((item) => item.id === intakeId);
        return found?.attachments || [];
      }

      return items.map((item: any, index: number) => {
        const fileName = item.FileName || "Attachment";
        const fileUrl = `${window.location.origin}${item.ServerRelativeUrl}`;
        const isImage = /\.(png|jpe?g|gif|webp|svg)$/i.test(fileName);

        return {
          id: index + 1,
          intakeId,
          fileName,
          fileUrl,
          imageUrl: isImage ? fileUrl : undefined,
        };
      });
    } catch {
      const found = this.requestRepo.getLocalState().find((item) => item.id === intakeId);
      return found?.attachments || [];
    }
  }
}
