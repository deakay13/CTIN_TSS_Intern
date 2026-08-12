import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_WARNINGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type { ISlaWarningPolicyRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaRecipientPermissionSetReference,
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningMilestone,
  SlaWarningNotificationChannel,
  SlaWarningThresholdType,
} from "../models/ISlaPolicyAdministration";

interface ILookupValue {
  Id?: number;
  Title?: string;
  PermissionSetCode?: string;
}

type IWarningItem = Record<string, unknown>;

interface IWarningFieldInfo {
  InternalName?: string;
  TypeAsString?: string;
}

interface IWarningFieldModes {
  recipientPermissionSetsMultiple: boolean;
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
    const items = await this.getAllItems<IWarningItem>(this.listTitle(), {
      select: [
        "Id",
        "SlaDefinitionId/Id",
        "MilestoneType",
        "ThresholdType",
        "ThresholdPercent",
        "ThresholdMinutes",
        "ActionType",
        "RecipientPermissionSets/Id",
        "RecipientPermissionSets/Title",
        "RecipientPermissionSets/PermissionSetCode",
        "NotificationChannels",
        "IsActive",
        "WarningKey",
      ],
      expand: ["SlaDefinitionId", "RecipientPermissionSets"],
      orderBy: [{ field: "Id" }],
      top: 200,
    });
    return items.reduce<ISlaWarningPolicyDefinition[]>((warnings, item) => {
      try {
        warnings.push(this.map(item));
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
    if (!fieldModes.recipientPermissionSetsMultiple && warning.recipientPermissionSets.length > 1) {
      throw new Error("Cột RecipientPermissionSets trên SharePoint chỉ cho phép một giá trị. Hãy bật Allow multiple values hoặc chỉ chọn một nhóm quyền ADM.");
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
      ThresholdType: warning.thresholdType,
      ThresholdPercent: warning.thresholdType === "Percent"
        ? warning.thresholdPercent
        : null,
      ThresholdMinutes: warning.thresholdType === "Minutes"
        ? warning.thresholdMinutes
        : null,
      ActionType: warning.action,
      RecipientPermissionSetsId: fieldModes.recipientPermissionSetsMultiple
        ? { results: warning.recipientPermissionSets.map((item) => item.id) }
        : warning.recipientPermissionSets[0].id,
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

  private map(item: IWarningItem): ISlaWarningPolicyDefinition {
    const slaLookup = item.SlaDefinitionId as ILookupValue | undefined;
    const slaDefinitionId = this.optionalNumber(slaLookup?.Id) || 0;
    if (slaDefinitionId <= 0) {
      throw new Error("SlaDefinitionId is required.");
    }
    const thresholdType = this.thresholdType(item.ThresholdType);
    const thresholdPercent = this.optionalNumber(item.ThresholdPercent);
    const thresholdMinutes = this.optionalNumber(item.ThresholdMinutes);
    const warning: ISlaWarningPolicyDefinition = {
      id: this.optionalNumber(item.Id) || 0,
      slaDefinitionId,
      milestone: this.milestone(item.MilestoneType),
      thresholdType,
      thresholdPercent: thresholdType === "Percent" ? thresholdPercent : undefined,
      thresholdMinutes: thresholdType === "Minutes" ? thresholdMinutes : undefined,
      action: this.action(item.ActionType),
      recipientPermissionSets: this.lookupValues(item.RecipientPermissionSets),
      notificationChannels: this.channels(item.NotificationChannels),
      isActive: item.IsActive !== false,
      warningKey: typeof item.WarningKey === "string" ? item.WarningKey : "",
    };
    return warning;
  }

  private validate(warning: ISlaWarningPolicyDefinition): void {
    if (warning.slaDefinitionId <= 0) throw new Error("Chính sách cảnh báo phải chọn SLA.");
    if (warning.thresholdType === "Percent") {
      if (warning.thresholdPercent === undefined || warning.thresholdPercent <= 0 || warning.thresholdPercent > 100) {
        throw new Error("Ngưỡng phần trăm phải lớn hơn 0 và không vượt quá 100.");
      }
    } else if (warning.thresholdMinutes === undefined || warning.thresholdMinutes <= 0) {
      throw new Error("Ngưỡng phút phải là số lớn hơn 0.");
    }
    if (!warning.recipientPermissionSets.length) {
      throw new Error("Chính sách cảnh báo phải chọn ít nhất một nhóm quyền ADM nhận thông báo.");
    }
    if (warning.notificationChannels.length !== 1) {
      throw new Error("Chính sách cảnh báo phải chọn đúng một kênh thông báo.");
    }
  }

  private lookupValues(value: unknown): ISlaRecipientPermissionSetReference[] {
    const raw = Array.isArray(value)
      ? value
      : value && typeof value === "object" && Array.isArray((value as { results?: unknown[] }).results)
        ? (value as { results: unknown[] }).results
        : [];
    return raw.reduce<ISlaRecipientPermissionSetReference[]>((items, candidate) => {
      const lookup = candidate as ILookupValue;
      if (typeof lookup?.Id === "number" && lookup.Id > 0) {
        items.push({
          id: lookup.Id,
          code: lookup.PermissionSetCode?.trim() || lookup.Title?.trim() || String(lookup.Id),
          title: lookup.Title?.trim() || lookup.PermissionSetCode?.trim() || String(lookup.Id),
        });
      }
      return items;
    }, []);
  }

  private channels(value: unknown): SlaWarningNotificationChannel[] {
    const raw = Array.isArray(value)
      ? value
      : value && typeof value === "object" && Array.isArray((value as { results?: unknown[] }).results)
        ? (value as { results: unknown[] }).results
        : typeof value === "string" ? value.split(";") : [];
    return raw.filter((item): item is SlaWarningNotificationChannel => item === "Email" || item === "Teams");
  }

  private thresholdType(value: unknown): SlaWarningThresholdType {
    return value === "Minutes" ? "Minutes" : "Percent";
  }

  private milestone(value: unknown): SlaWarningMilestone {
    if (value === "Response" || value === "FirstResponse") return "Response";
    if (value === "Onsite") return "Onsite";
    if (value === "Workaround") return "Workaround";
    return "Resolution";
  }

  private action(value: unknown): SlaWarningAction {
    if (value === "L1" || value === "EscalateL1") return "EscalateL1";
    if (value === "L2" || value === "EscalateL2") return "EscalateL2";
    if (value === "L3" || value === "EscalateL3") return "EscalateL3";
    if (value === "Leadership") return "Leadership";
    return "Warn";
  }

  private key(warning: ISlaWarningPolicyDefinition): string {
    const threshold = warning.thresholdType === "Percent"
      ? warning.thresholdPercent
      : warning.thresholdMinutes;
    return [warning.slaDefinitionId, warning.milestone, warning.thresholdType, threshold, warning.action].join(":");
  }

  private title(warning: ISlaWarningPolicyDefinition): string {
    const threshold = warning.thresholdType === "Percent"
      ? `${warning.thresholdPercent}%`
      : `${warning.thresholdMinutes} phút`;
    return `${warning.milestone} - ${threshold} - ${warning.action}`;
  }

  private clone(warning: ISlaWarningPolicyDefinition, id: number, warningKey: string): ISlaWarningPolicyDefinition {
    return {
      ...warning,
      id,
      warningKey,
      recipientPermissionSets: warning.recipientPermissionSets.map((item) => ({ ...item })),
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
        recipientPermissionSetsMultiple: true,
        notificationChannelsMultiple: true,
      };
    }
    const listTitle = this.listTitle().replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${listTitle}')/fields` +
      "?$select=InternalName,TypeAsString" +
      "&$filter=InternalName eq 'RecipientPermissionSets' or InternalName eq 'NotificationChannels'";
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
    const isMultiple = (internalName: string): boolean => {
      const field = fields.find((item) => item.InternalName === internalName);
      if (!field) throw new Error(`Không tìm thấy internal field '${internalName}' trong ${this.listTitle()}.`);
      return field.TypeAsString === "LookupMulti" ||
        field.TypeAsString === "MultiChoice";
    };
    return {
      recipientPermissionSetsMultiple: isMultiple("RecipientPermissionSets"),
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
