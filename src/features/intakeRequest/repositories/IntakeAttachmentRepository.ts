import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";
import {
  ENV_TSS_INTAKE_REQUESTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IIntakeAttachment } from "../models/IIntakeRequest";
import type { IIntakeAttachmentRepository } from "../models/IIntakeRepositories";

export default class IntakeAttachmentRepository extends ListRepository implements IIntakeAttachmentRepository {
  public constructor(context: WebPartContext | undefined) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async getAttachmentsForIntake(intakeId: number): Promise<readonly IIntakeAttachment[]> {
    if (!this.context || !this.context.spHttpClient) {
      return [];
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
    } catch (err) {
      console.warn(`[IntakeAttachment] Could not fetch attachments for ${intakeId}:`, err);
      return [];
    }
  }

  public async uploadIntakeAttachment(intakeId: number, file: File, fileName: string): Promise<void> {
    if (!this.context || !this.context.spHttpClient || !this.context.pageContext) {
      console.warn("[IntakeAttachment] No SPHttpClient available, skipping upload.");
      return;
    }

    try {
      const fileBuffer = await file.arrayBuffer();
      const siteUrl = ENV_TSS_TARGET_SITE_URL || this.context.pageContext.web.absoluteUrl;
      const uploadEndpoint = `${siteUrl}/_api/web/lists/getByTitle('${ENV_TSS_INTAKE_REQUESTS_LIST_TITLE}')/items(${intakeId})/AttachmentFiles/add(FileName='${encodeURIComponent(fileName)}')`;
      const uploadRes = await this.context.spHttpClient.post(uploadEndpoint, SPHttpClient.configurations.v1, {
        body: fileBuffer,
        headers: { "Accept": "application/json;odata=nometadata", "Content-Type": "application/octet-stream" }
      });
      if (!uploadRes.ok) {
        throw new Error(`Upload failed with status ${uploadRes.status}`);
      }
    } catch (err) {
      console.error(`[IntakeAttachment] Exception attaching file ${fileName}:`, err);
      throw new Error(`Lỗi tải tệp đính kèm: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
