import {
  canPerformSupportAction,
  type ISupportAccess,
} from "@features/supportAccess";
import type { ISlaPolicy } from "@features/supportCatalog";

import type {
  INewSlaPolicyVersion,
  IPublishSlaPolicyInput,
  ISlaPolicyCatalog,
} from "../models/ISlaPolicyCatalog";

const OPTIONAL_TARGET_FIELDS = [
  "onsiteMinutes",
  "workaroundMinutes",
  "resolutionMinutes",
  "updateMinutes",
] as const;

export default class SlaPolicyService {
  public constructor(private readonly catalog: ISlaPolicyCatalog) {}

  public async publishNextVersion(
    actor: ISupportAccess,
    input: IPublishSlaPolicyInput,
  ): Promise<ISlaPolicy> {
    this.ensureCatalogPermission(actor);
    this.validate(input);

    const activePolicy = await this.catalog.findActiveByProjectAndSeverity(
      input.supportProjectId,
      input.severity,
    );
    const nextPolicy: INewSlaPolicyVersion = {
      ...input,
      version: activePolicy ? activePolicy.version + 1 : 1,
      isActive: true,
    };

    return this.catalog.publish(nextPolicy, activePolicy?.id);
  }

  public async retire(
    actor: ISupportAccess,
    policyId: number,
  ): Promise<ISlaPolicy> {
    this.ensureCatalogPermission(actor);
    if (!Number.isInteger(policyId) || policyId <= 0) {
      throw new Error("SLA policy ID must be a positive integer.");
    }
    return this.catalog.retire(policyId);
  }

  private ensureCatalogPermission(actor: ISupportAccess): void {
    if (!canPerformSupportAction(actor, "ManageCatalog")) {
      throw new Error("Actor is not permitted to manage SLA policies.");
    }
  }

  private validate(input: IPublishSlaPolicyInput): void {
    if (!input.code.trim()) throw new Error("SLA policy code is required.");
    if (!Number.isInteger(input.supportProjectId) || input.supportProjectId <= 0) {
      throw new Error("Support project ID must be a positive integer.");
    }

    this.ensurePositiveTarget(input.responseMinutes, "responseMinutes");
    OPTIONAL_TARGET_FIELDS.forEach((field) => {
      const value = input[field];
      if (value !== undefined) this.ensurePositiveTarget(value, field);
    });
    this.ensureThresholds(input.warningPercent, input.riskPercent);

    if (
      input.calendarType === "BusinessHours" &&
      (!input.businessCalendarId ||
        !Number.isInteger(input.businessCalendarId) ||
        input.businessCalendarId <= 0)
    ) {
      throw new Error("A business calendar is required for a BusinessHours policy.");
    }
  }

  private ensurePositiveTarget(value: number, field: string): void {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`SLA target '${field}' must be greater than zero.`);
    }
  }

  private ensureThresholds(warningPercent: number, riskPercent: number): void {
    if (
      !Number.isFinite(warningPercent) ||
      !Number.isFinite(riskPercent) ||
      warningPercent <= 0 ||
      warningPercent >= riskPercent ||
      riskPercent >= 100
    ) {
      throw new Error("SLA threshold ordering must satisfy 0 < warning < risk < 100.");
    }
  }
}
