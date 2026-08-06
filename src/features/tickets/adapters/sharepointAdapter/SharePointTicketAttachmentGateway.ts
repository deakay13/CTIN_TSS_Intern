import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ISharePointAttachment } from "@core/models";
import { ENV_TSS_TARGET_SITE_URL, ENV_TSS_TICKETS_LIST_TITLE } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ITicketAttachmentGateway } from "../../contracts/ITicketDependencyGateways";

/** Native SharePoint attachment persistence for TSS_Tickets. */
export class SharePointTicketAttachmentGateway extends ListRepository implements ITicketAttachmentGateway {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async list(ticketId: number): Promise<readonly ISharePointAttachment[]> {
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      throw new Error("Ticket attachment lookup requires a valid Ticket ID.");
    }
    return this.getAttachments(this.requiredListTitle(), ticketId);
  }

  public async upload(
    ticketId: number,
    fileName: string,
    fileContent: Blob | ArrayBuffer,
  ): Promise<ISharePointAttachment> {
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      throw new Error("Ticket attachment upload requires a valid Ticket ID.");
    }
    if (!fileName.trim()) {
      throw new Error("Ticket attachment filename is required.");
    }
    return this.uploadAttachment(this.requiredListTitle(), ticketId, fileName.trim(), fileContent);
  }

  private requiredListTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) {
      throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKETS_LIST_TITLE;
  }
}
