import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_DATA_SOURCE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  IIntakeIntegrationLog,
  INotificationLog,
} from "../models/IIntakeRequest";
import type { IIntakeLogRepository } from "../models/IIntakeRepositories";

export const MOCK_INTEGRATION_LOGS: readonly IIntakeIntegrationLog[] = [];

export default class IntakeLogRepository extends ListRepository implements IIntakeLogRepository {
  private localLogs: IIntakeIntegrationLog[] = [...MOCK_INTEGRATION_LOGS];

  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async getNotificationLogs(intakeId?: number): Promise<readonly INotificationLog[]> {
    if (!this.context || !this.context.spHttpClient) {
      return [];
    }

    try {
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, {
        select: ["Id", "Channel", "Status", "TicketID/Id", "IntakeID/Id", "Created"],
        expand: ["TicketID", "IntakeID"],
        filter: intakeId ? `IntakeID/Id eq ${intakeId}` : undefined,
        orderBy: [{ field: "Created", ascending: false }],
        top: 100,
      });

      const items = queryResult.items || [];
      return items.map((item) => ({
        id: Number(item.Id),
        channel: String(item.Channel || "Email"),
        status: String(item.Status || "Success"),
        ticketId: (item.TicketID as any)?.Id ? Number((item.TicketID as any).Id) : undefined,
        intakeId: (item.IntakeID as any)?.Id ? Number((item.IntakeID as any).Id) : undefined,
        created: String(item.Created || new Date().toISOString()),
      }));
    } catch {
      return [];
    }
  }

  public async getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]> {
    return this.localLogs;
  }

  public async retryIntegrationSync(channelId: number): Promise<void> {
    const target = this.localLogs.find((l) => l.id === channelId);
    if (target) {
      target.status = "Success";
      target.lastSyncTime = new Date().toISOString();
      target.errorMessage = undefined;
      target.recordsProcessed += 5;
    }
  }
}
