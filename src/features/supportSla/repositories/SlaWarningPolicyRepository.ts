import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_WARNINGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type { ISlaWarningPolicyRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningMilestone,
  SlaWarningNotificationChannel,
  SlaWarningRecipientTarget,
} from "../models/ISlaPolicyAdministration";

interface ILookupValue {
  Id?: number;
}

type IWarningItem = Record<string, unknown>;

interface IWarningFieldInfo {
  InternalName?: string;
  TypeAsString?: string;
}

interface IWarningFieldModes {
  recipientTargetsExists: boolean;
  recipientTargetsMultiple: boolean;
  notificationChannelsMultiple: boolean;
}

/** SharePoint adapter for TSS_SLAWarnings. */
export default class SlaWarningPolicyRepository
extends ListRepository
implements ISlaWarningPolicyRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<readonly ISlaWarningPolicyDefinition[]> {
    const fieldModes = await this.getFieldModes();
    const items = await this.getAllItems<IWarningItem>(this.listTitle(), {
      select: [
        "Id",
        "SlaDefinitionId/Id",
        "MilestoneType",
        "ThresholdMinutes",
        "ActionType",
        ...(fieldModes.recipientTargetsExists ? ["RecipientTargets"] : []),
        "NotificationChannels",
        "IsActive",
        "WarningKey",
      ],
      expand: ["SlaDefinitionId"],
      orderBy: [{ field: "Id" }],
      top: 200,
    });
    return items.reduce<ISlaWarningPolicyDefinition[]>((warnings, item) => {
      try {
        warnings.push(this.map(item, !fieldModes.recipientTargetsExists));
      } catch (caught) {
        console.warn("Ignoring invalid SLA warning policy item.", {
          id: item.Id,
          error: caught,
        });
      }
      return warnings;
    }, []);
  }

  public async save(
    warning: ISlaWarningPolicyDefinition,
  ): Promise<ISlaWarningPolicyDefinition> {
    this.validate(warning);
    const fieldModes = await this.getFieldModes();
    if (!fieldModes.recipientTargetsExists) {
      throw new Error(
        "List TSS_SLAWarnings chưa có cột RecipientTargets. " +
        "Hãy chạy migration migrate-sla-warning-recipient-targets.js trước khi lưu chính sách cảnh báo.",
      );
    }
    if (!fieldModes.recipientTargetsMultiple && warning.recipientTargets.length > 1) {
      throw new Error("Cột RecipientTargets trên SharePoint phải cho phép chọn nhiều đối tượng nhận cảnh báo.");
    }
    if (!fieldModes.notificationChannelsMultiple && warning.notificationChannels.length > 1) {
      throw new Error("Cột NotificationChannels trên SharePoint chỉ cho phép một giá trị. Hãy bật Allow multiple selections hoặc chỉ chọn một kênh gửi.");
    }
    const warningKey = this.key(warning);
    const duplicate = await this.getItems<{ Id?: number }>(this.listTitle(), {
      select: ["Id"],
      filter: `WarningKey eq '${this.escape(warningKey)}'`,
      top: 2,
    });
    if (duplicate.items.some((item) => item.Id !== warning.id)) {
      throw new Error("Đã tồn tại chính sách cảnh báo có cùng SLA, mốc, ngưỡng và hành động.");
    }

    const values = {
      Title: this.title(warning),
      SlaDefinitionIdId: warning.slaDefinitionId,
      MilestoneType: warning.milestone,
      ThresholdMinutes: warning.thresholdMinutes,
      ActionType: warning.action,
      RecipientTargets: fieldModes.recipientTargetsMultiple
        ? { results: warning.recipientTargets.slice() }
        : warning.recipientTargets[0],
      NotificationChannels: fieldModes.notificationChannelsMultiple
        ? { results: warning.notificationChannels.slice() }
        : warning.notificationChannels[0],
      IsActive: warning.isActive,
      WarningKey: warningKey,
    };

    if (warning.id > 0) {
      await this.updateItem(this.listTitle(), warning.id, values);
      return this.clone(warning, warning.id, warningKey);
    }
    const created = await this.addItem<{ Id?: number }>(this.listTitle(), values);
    if (!created.Id) {
      throw new Error("SharePoint không trả về ID của chính sách cảnh báo.");
    }
    return this.clone(warning, created.Id, warningKey);
  }

  private map(item: IWarningItem, useActionDefaults: boolean): ISlaWarningPolicyDefinition {
    const slaLookup = item.SlaDefinitionId as ILookupValue | undefined;
    const slaDefinitionId = this.optionalNumber(slaLookup?.Id) || 0;
    if (slaDefinitionId <= 0) {
      throw new Error("SlaDefinitionId is required.");
    }
    const action = this.action(item.ActionType);
    const warning: ISlaWarningPolicyDefinition = {
      id: this.optionalNumber(item.Id) || 0,
      slaDefinitionId,
      milestone: this.milestone(item.MilestoneType),
      thresholdMinutes: this.optionalNumber(item.ThresholdMinutes) || 0,
      action,
      recipientTargets: useActionDefaults
        ? this.defaultRecipientTargets(action)
        : this.recipientTargets(item.RecipientTargets),
      notificationChannels: this.channels(item.NotificationChannels),
      isActive: item.IsActive !== false,
      warningKey: typeof item.WarningKey === "string" ? item.WarningKey : "",
    };
    return warning;
  }

  private validate(warning: ISlaWarningPolicyDefinition): void {
    if (warning.slaDefinitionId <= 0) throw new Error("Chính sách cảnh báo phải chọn SLA.");
    if (!Number.isInteger(warning.thresholdMinutes) || warning.thresholdMinutes <= 0) {
      throw new Error("Ngưỡng cảnh báo phải là số phút nguyên dương.");
    }
    if (!warning.recipientTargets.length) {
      throw new Error("Chính sách cảnh báo phải chọn ít nhất một đối tượng nhận cảnh báo.");
    }
    if (warning.action === "Leadership" && warning.recipientTargets.indexOf("Leadership") < 0) {
      throw new Error("Cảnh báo cấp Lãnh đạo phải có đối tượng nhận là Lãnh đạo.");
    }
    if (warning.action !== "Leadership" && warning.recipientTargets.indexOf("Leadership") >= 0) {
      throw new Error("Đối tượng Lãnh đạo chỉ được dùng cho hành động chuyển cấp Lãnh đạo.");
    }
    if (warning.notificationChannels.length !== 1) {
      throw new Error("Chính sách cảnh báo phải chọn đúng một kênh thông báo.");
    }
  }

  private recipientTargets(value: unknown): SlaWarningRecipientTarget[] {
    const raw = Array.isArray(value)
      ? value
      : value && typeof value === "object" && Array.isArray((value as { results?: unknown[] }).results)
        ? (value as { results: unknown[] }).results
        : typeof value === "string" ? value.split(";") : [];
    return raw.filter((item): item is SlaWarningRecipientTarget =>
      item === "Assignee" || item === "TeamLead" || item === "TicketCreator" || item === "Leadership");
  }

  private defaultRecipientTargets(action: SlaWarningAction): SlaWarningRecipientTarget[] {
    if (action === "Leadership") return ["Assignee", "TeamLead", "Leadership"];
    if (action === "Warn") return ["Assignee"];
    return ["Assignee", "TeamLead"];
  }

  private channels(value: unknown): SlaWarningNotificationChannel[] {
    const raw = Array.isArray(value)
      ? value
      : value && typeof value === "object" && Array.isArray((value as { results?: unknown[] }).results)
        ? (value as { results: unknown[] }).results
        : typeof value === "string" ? value.split(";") : [];
    return raw.filter((item): item is SlaWarningNotificationChannel => item === "Email" || item === "Teams");
  }

  private milestone(value: unknown): SlaWarningMilestone {
    if (value === "Response" || value === "FirstResponse") return "Response";
    if (value === "Onsite") return "Onsite";
    if (value === "Workaround") return "Workaround";
    return "Resolution";
  }

  private action(value: unknown): SlaWarningAction {
    if (value === "L1" || value === "EscalateL1") return "L1";
    if (value === "L2" || value === "EscalateL2") return "L2";
    if (value === "L3" || value === "EscalateL3") return "L3";
    if (value === "Leadership") return "Leadership";
    return "Warn";
  }

  private key(warning: ISlaWarningPolicyDefinition): string {
    return [warning.slaDefinitionId, warning.milestone, warning.thresholdMinutes, warning.action].join(":");
  }

  private title(warning: ISlaWarningPolicyDefinition): string {
    return `${warning.milestone} - ${warning.thresholdMinutes} phút - ${warning.action}`;
  }

  private clone(warning: ISlaWarningPolicyDefinition, id: number, warningKey: string): ISlaWarningPolicyDefinition {
    return {
      ...warning,
      id,
      warningKey,
      recipientTargets: warning.recipientTargets.slice(),
      notificationChannels: warning.notificationChannels.slice(),
    };
  }

  /**
   * SharePoint uses different JSON shapes for single and multi-value fields.
   * Read the live metadata because display names do not reveal this setting.
   */
  private async getFieldModes(): Promise<IWarningFieldModes> {
    const client = this.context?.spHttpClient;
    if (!client) {
      // Unit-test/legacy fallback matches the intended list design.
      return {
        recipientTargetsExists: true,
        recipientTargetsMultiple: true,
        notificationChannelsMultiple: true,
      };
    }
    const listTitle = this.listTitle().replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')/fields` +
      "?$select=InternalName,TypeAsString" +
      "&$filter=InternalName eq 'RecipientTargets' or InternalName eq 'NotificationChannels'";
    const response = await fetchWithRetryAndTimeout(client, endpoint, "GET");
    if (!response.ok) {
      throw new Error(`Không thể đọc cấu hình cột của ${this.listTitle()} để tạo chính sách cảnh báo.`);
    }
    const payload = await response.json();
    const fields: IWarningFieldInfo[] = Array.isArray(payload?.value)
      ? payload.value
      : Array.isArray(payload?.d?.results)
        ? payload.d.results
        : [];
    const recipientTargetsExists = fields.some((item) => item.InternalName === "RecipientTargets");
    const isMultiple = (internalName: string): boolean => {
      const field = fields.find((item) => item.InternalName === internalName);
      if (!field) throw new Error(`Không tìm thấy internal field '${internalName}' trong ${this.listTitle()}.`);
      return field.TypeAsString === "LookupMulti" ||
        field.TypeAsString === "MultiChoice";
    };
    return {
      recipientTargetsExists,
      recipientTargetsMultiple: recipientTargetsExists ? isMultiple("RecipientTargets") : false,
      notificationChannelsMultiple: isMultiple("NotificationChannels"),
    };
  }

  private optionalNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  private escape(value: string): string {
    return value.replace(/'/g, "''");
  }

  private listTitle(): string {
    if (!ENV_TSS_SLA_WARNINGS_LIST_TITLE) {
      throw new Error("TSS_SLA_WARNINGS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SLA_WARNINGS_LIST_TITLE;
  }
}
