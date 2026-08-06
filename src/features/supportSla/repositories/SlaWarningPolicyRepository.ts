import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_SLA_WARNINGS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { ISlaWarningPolicyRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaWarningPolicyDefinition,
  SlaWarningAction,
  SlaWarningMilestone,
} from "../models/ISlaPolicyAdministration";

interface ILookupValue {
  Id: number;
}

type IWarningItem = Record<
  string,
  string | number | boolean | ILookupValue | undefined
>;

/** SharePoint adapter for the fields currently owned by TSS_SLAWarnings. */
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
        "ThresholdPercent",
        "ActionType",
      ],
      expand: ["SlaDefinitionId"],
      orderBy: [{ field: "Id" }],
      top: 200,
    });
    return items.reduce<ISlaWarningPolicyDefinition[]>((warnings, item) => {
      try {
        warnings.push(this.map(item));
      } catch (caught) {
        // Keep valid warning rules visible when a legacy row has an invalid
        // lookup/choice after a SharePoint schema change.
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
    if (warning.thresholdMinutes !== undefined) {
      throw new Error(
        "The live TSS_SLAWarnings schema only stores ThresholdPercent; add ThresholdMinutes before saving a duration rule.",
      );
    }
    const action = this.toSharePointAction(warning.action);
    const duplicate = await this.getItems<{ Id?: number }>(this.listTitle(), {
      select: ["Id"],
      filter: `SlaDefinitionIdId eq ${warning.slaDefinitionId} and MilestoneType eq '${this.escape(warning.milestone)}' and ActionType eq '${this.escape(action)}'`,
      top: 2,
    });
    if (duplicate.items.some((item) => item.Id !== warning.id)) {
      throw new Error("A warning rule with the same SLA, milestone and action already exists.");
    }
    const values = {
      Title: this.key(warning),
      SlaDefinitionIdId: warning.slaDefinitionId,
      MilestoneType: warning.milestone,
      ThresholdPercent: warning.thresholdPercent,
      ActionType: action,
    };
    if (warning.id > 0) {
      await this.updateItem(this.listTitle(), warning.id, values);
      return {
        ...warning,
        recipients: warning.recipients.slice(),
      };
    }
    const created = await this.addItem<{ Id?: number }>(
      this.listTitle(),
      values,
    );
    if (!created.Id) {
      throw new Error("SharePoint did not return the warning policy ID.");
    }
    return {
      ...warning,
      id: created.Id,
      recipients: warning.recipients.slice(),
    };
  }

  private map(item: IWarningItem): ISlaWarningPolicyDefinition {
    const lookup = item.SlaDefinitionId;
    const slaDefId = (lookup && typeof lookup === "object" && typeof lookup.Id === "number" && lookup.Id > 0) ? lookup.Id : 0;
    return {
      id: this.optionalNumber(item.Id) || 0,
      slaDefinitionId: slaDefId,
      milestone: this.milestone(item.MilestoneType),
      thresholdPercent: this.optionalNumber(item.ThresholdPercent) || 80,
      action: this.fromSharePointAction(item.ActionType),
      recipients: [],
      isActive: true,
    };
  }

  private validate(warning: ISlaWarningPolicyDefinition): void {
    if (warning.slaDefinitionId <= 0) {
      throw new Error("Warning policy requires an SLA definition.");
    }
    if (warning.thresholdPercent === undefined && warning.thresholdMinutes === undefined) {
      throw new Error("Warning policy requires a threshold.");
    }
    if (warning.thresholdPercent !== undefined && warning.thresholdMinutes !== undefined) {
      throw new Error("Warning policy requires exactly one threshold type.");
    }
    if (
      warning.thresholdPercent !== undefined &&
      (warning.thresholdPercent <= 0 || warning.thresholdPercent > 100)
    ) {
      throw new Error("Warning threshold percent must be between 0 and 100.");
    }
  }

  private milestone(value: IWarningItem[string]): SlaWarningMilestone {
    if (typeof value === "string") {
      const normalized = value.trim();
      if (normalized === "Response" || normalized === "FirstResponse") return "Response";
      if (normalized === "Onsite") return "Onsite";
      if (normalized === "Workaround") return "Workaround";
      if (normalized === "Resolution" || normalized === "Resolved") return "Resolution";
    }
    return "Resolution";
  }

  private fromSharePointAction(value: IWarningItem[string]): SlaWarningAction {
    if (typeof value === "string") {
      const normalized = value.trim();
      if (normalized === "L2" || normalized === "EscalateL2") return "EscalateL2";
      if (normalized === "L3" || normalized === "EscalateL3") return "EscalateL3";
      if (normalized === "L1" || normalized === "EscalateL1") return "EscalateL1";
      if (normalized === "Leadership") return "Leadership";
      if (normalized === "Warn" || normalized === "Warning" || normalized === "Email") return "Warn";
    }
    return "Warn";
  }

  private toSharePointAction(action: SlaWarningAction): string {
    if (action === "EscalateL2") return "L2";
    if (action === "EscalateL3") return "L3";
    return action;
  }

  private key(warning: ISlaWarningPolicyDefinition): string {
    return [
      warning.slaDefinitionId,
      warning.milestone,
      warning.action,
    ].join(":");
  }

  private escape(value: string): string {
    return value.replace(/'/g, "''");
  }

  private requiredNumber(value: unknown, field: string): number {
    const parsed = this.optionalNumber(value);
    if (parsed === undefined) {
      throw new Error(`Warning policy field '${field}' is required.`);
    }
    return parsed;
  }

  private optionalNumber(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value)
      ? value
      : undefined;
  }

  private listTitle(): string {
    if (!ENV_TSS_SLA_WARNINGS_LIST_TITLE) {
      throw new Error("TSS_SLA_WARNINGS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SLA_WARNINGS_LIST_TITLE;
  }
}
