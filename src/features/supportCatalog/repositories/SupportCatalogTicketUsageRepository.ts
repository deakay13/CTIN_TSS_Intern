import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { IOpenTicketReference } from "../models/ISupportCatalogManagement";

const OPEN_TICKET_STATUSES = [
  "New",
  "Triage",
  "Assigned",
  "InProgress",
  "Waiting",
  "Resolved",
  "PendingApproval",
] as const;

export default class SupportCatalogTicketUsageRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async hasOpenTickets(reference: IOpenTicketReference): Promise<boolean> {
    const filters: string[] = [];
    this.addLookupFilter(filters, "CustomerIdId", reference.customerId);
    this.addLookupFilter(filters, "ProjectIdId", reference.projectId);
    this.addLookupFilter(filters, "DeviceIdId", reference.deviceId);
    if (filters.length === 0) {
      throw new Error("Cần ít nhất một tham chiếu MDM hợp lệ để kiểm tra Ticket đang mở.");
    }

    const statusFilter = OPEN_TICKET_STATUSES
      .map((status) => `Status eq '${status}'`)
      .join(" or ");
    const result = await this.getItems<{ Id?: unknown }>(this.getConfiguredListTitle(), {
      select: ["Id"],
      filter: `(${statusFilter}) and ${filters.join(" and ")}`,
      top: 1,
    });
    return result.items.length > 0;
  }

  private addLookupFilter(filters: string[], field: string, value?: number): void {
    if (value === undefined) return;
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`Giá trị ${field} dùng để kiểm tra Ticket không hợp lệ.`);
    }
    filters.push(`${field} eq ${value}`);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) {
      throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_TICKETS_LIST_TITLE;
  }
}
