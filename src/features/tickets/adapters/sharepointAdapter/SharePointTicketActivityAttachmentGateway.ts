import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ISharePointAttachment } from "@core/models";
import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketActivityAttachmentGateway } from "../../contracts/ITicketDependencyGateways";

/** Native SharePoint attachments owned by a single TSS_TicketActivities item. */
export class SharePointTicketActivityAttachmentGateway
  extends ListRepository
  implements ITicketActivityAttachmentGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(activityId: number): Promise<readonly ISharePointAttachment[]> {
    this.validateActivityId(activityId);
    return this.getAttachments(this.requiredListTitle(), activityId);
  }

  public async upload(
    activityId: number,
    fileName: string,
    fileContent: Blob | ArrayBuffer,
  ): Promise<ISharePointAttachment> {
    this.validateActivityId(activityId);
    const normalizedName = fileName.trim();
    if (!normalizedName) throw new Error("Worklog attachment filename is required.");
    const listTitle = this.requiredListTitle();
    const existing = (await this.getAttachments(listTitle, activityId))
      .find((item) => item.fileName.toLowerCase() === normalizedName.toLowerCase());
    if (existing) return existing;
    try {
      return await this.uploadAttachment(listTitle, activityId, normalizedName, fileContent);
    } catch (error) {
      // Two retries can race after the initial list call. If the other request
      // created the native attachment, treat this request as idempotent success.
      const reconciled = (await this.getAttachments(listTitle, activityId))
        .find((item) => item.fileName.toLowerCase() === normalizedName.toLowerCase());
      if (reconciled) return reconciled;
      throw error;
    }
  }

  private validateActivityId(activityId: number): void {
    if (!Number.isInteger(activityId) || activityId <= 0) {
      throw new Error("Worklog attachment lookup requires a valid Activity ID.");
    }
  }

  private requiredListTitle(): string {
    if (!ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE) {
      throw new Error("TSS_TICKET_ACTIVITIES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKET_ACTIVITIES_LIST_TITLE;
  }
}

