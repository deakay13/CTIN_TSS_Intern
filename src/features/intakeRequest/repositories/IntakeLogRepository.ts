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
        select: ["Id", "Channel", "Status", "TicketID/Id", "IntakeID/Id", "Created", "IdempotencyKey", "EntityKey", "RecipientsJson", "ActionType", "LastError"],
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
        idempotencyKey: item.IdempotencyKey ? String(item.IdempotencyKey) : undefined,
        entityKey: item.EntityKey ? String(item.EntityKey) : undefined,
        recipientsJson: item.RecipientsJson ? String(item.RecipientsJson) : undefined,
        actionType: item.ActionType ? String(item.ActionType) : undefined,
        lastError: item.LastError ? String(item.LastError) : undefined,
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

  public async addNotificationLog(payload: Partial<INotificationLog>): Promise<void> {
    if (!this.context || !this.context.spHttpClient) {
      return;
    }

    try {
      const spPayload: Record<string, unknown> = {
        Status: payload.status,
      };

      if (payload.channel) spPayload.Channel = payload.channel;
      if (payload.ticketId) spPayload.TicketIdId = payload.ticketId;
      if (payload.intakeId) spPayload.IntakeIdId = payload.intakeId;
      if (payload.sourceModule) spPayload.SourceModule = payload.sourceModule;
      if (payload.idempotencyKey) spPayload.IdempotencyKey = payload.idempotencyKey;
      if (payload.entityKey) spPayload.EntityKey = payload.entityKey;
      if (payload.ticketSLAId) spPayload.TicketSLAIdId = payload.ticketSLAId;
      if (payload.projectId) spPayload.ProjectIdId = payload.projectId;
      if (payload.slaDefinitionId) spPayload.SLADefinitionIdId = payload.slaDefinitionId;
      if (payload.warningRuleId) spPayload.WarningRuleIdId = payload.warningRuleId;
      if (payload.target) spPayload.Target = payload.target;
      if (payload.actionType) spPayload.ActionType = payload.actionType;
      let finalRecipients = payload.recipientsJson;
      if (!finalRecipients) {
        const currentUserEmail = this.context?.pageContext?.user?.email || this.context?.pageContext?.user?.loginName || "system@ctin.vn";
        finalRecipients = JSON.stringify({ actorId: currentUserEmail });
      }
      if (finalRecipients) spPayload.RecipientsJson = finalRecipients;
      if (payload.retryCount !== undefined) spPayload.RetryCount = payload.retryCount;
      if (payload.maxRetries !== undefined) spPayload.MaxRetries = payload.maxRetries;
      if (payload.nextAttemptAt) spPayload.NextAttemptAt = payload.nextAttemptAt;
      if (payload.sentAt) spPayload.SentAt = payload.sentAt;
      if (payload.lastError) spPayload.LastError = payload.lastError;

      await this.addItem(ENV_TSS_NOTIFICATION_LOGS_LIST_TITLE, spPayload);
    } catch (error) {
      // Bọc try catch để lỗi log không ảnh hưởng tiến trình chính
      console.warn("Failed to write notification log", error);
    }
  }
}
