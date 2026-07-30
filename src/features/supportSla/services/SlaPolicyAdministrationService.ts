import type { ISlaPolicyAdministrationRecord, ISlaPolicyDraftInput, ISlaWarningPolicyDefinition } from "../models/ISlaPolicyAdministration";

const TARGET_FIELDS = ["responseMinutes", "onsiteMinutes", "workaroundMinutes", "resolutionMinutes", "updateMinutes"] as const;

/** Pure rules for Phase 02; repositories call this before persisting a draft or publish version. */
export default class SlaPolicyAdministrationService {
  public validateDraft(input: ISlaPolicyDraftInput): void {
    if (!input.code.trim() || !input.name.trim()) throw new Error("SLA code and name are required.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom)) throw new Error("Effective from must use YYYY-MM-DD.");
    if (input.effectiveTo && (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveTo) || input.effectiveTo < input.effectiveFrom)) throw new Error("Effective to must be on or after effective from.");
    if (!Number.isInteger(input.priority) || input.priority <= 0) throw new Error("Priority must be a positive integer.");
    TARGET_FIELDS.forEach((field) => { const value = input[field]; if (field === "responseMinutes" || value !== undefined) this.ensurePositive(value as number, field); });
    if (input.calendarType === "BusinessHours" && (!input.businessCalendarId || input.businessCalendarId <= 0)) throw new Error("BusinessHours requires an active business calendar.");
  }

  public publish(draft: ISlaPolicyDraftInput, existing: readonly ISlaPolicyAdministrationRecord[]): ISlaPolicyAdministrationRecord {
    this.validateDraft(draft);
    const conflict = existing.some((item) => item.status === "Published" && item.code === draft.code && item.priority === draft.priority && this.overlaps(item, draft));
    if (conflict) throw new Error("A Published SLA version already overlaps this effective period and priority.");
    const predecessor = existing.filter((item) => item.code === draft.code).sort((a, b) => b.version - a.version)[0];
    return { ...draft, id: 0, version: predecessor ? predecessor.version + 1 : 1, status: "Published" };
  }

  public validateWarning(policy: Omit<ISlaWarningPolicyDefinition, "id">): void {
    const hasPercent = policy.thresholdPercent !== undefined;
    const hasMinutes = policy.thresholdMinutes !== undefined;
    if (hasPercent === hasMinutes) throw new Error("Warning policy requires exactly one threshold: percent or minutes.");
    if (hasPercent && (policy.thresholdPercent! <= 0 || policy.thresholdPercent! > 100)) throw new Error("Warning percent must be in (0, 100].");
    if (hasMinutes && policy.thresholdMinutes! <= 0) throw new Error("Warning duration must be positive.");
    if (!policy.recipients.length) throw new Error("Warning policy requires at least one recipient.");
  }

  private ensurePositive(value: number, field: string): void { if (!Number.isFinite(value) || value <= 0) throw new Error(`${field} must be greater than zero.`); }
  private overlaps(existing: ISlaPolicyAdministrationRecord, candidate: ISlaPolicyDraftInput): boolean { return (!existing.effectiveTo || existing.effectiveTo >= candidate.effectiveFrom) && (!candidate.effectiveTo || candidate.effectiveTo >= existing.effectiveFrom); }
}
