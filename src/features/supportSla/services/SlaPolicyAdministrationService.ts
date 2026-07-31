import type { ISlaPolicyAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import {
  buildSlaCodeVersion,
  normalizeSlaCode,
  SlaCodeAlreadyExistsError,
  SlaCodeVersionConflictError,
} from "./SlaCodeVersionPolicy";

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
    const normalizedDraft = this.normalizeDraft(draft);
    this.validateDraft(normalizedDraft);
    this.ensureNoPublishedOverlap(normalizedDraft, existing);
    const predecessor = existing
      .filter((item) => normalizeSlaCode(item.code) === normalizedDraft.code)
      .sort((a, b) => b.version - a.version)[0];
    return {
      ...normalizedDraft,
      id: 0,
      version: predecessor ? predecessor.version + 1 : 1,
      status: "Published",
    };
  }

  public async execute(
    command: ISlaPublishCommand,
    repository: ISlaPolicyAdministrationRepository,
  ): Promise<ISlaPolicyAdministrationRecord> {
    if (command.intent === "CreateNewCode") {
      if (command.sourcePolicyId !== undefined) {
        throw new Error("CreateNewCode không nhận sourcePolicyId.");
      }
      return this.createNewCode(command.draft, repository);
    }
    if (!command.sourcePolicyId) {
      throw new Error("CreateNewVersion yêu cầu sourcePolicyId.");
    }
    return this.createNextVersion(
      command.sourcePolicyId,
      command.draft,
      repository,
    );
  }

  public async createNewCode(
    draft: ISlaPolicyDraftInput,
    repository: ISlaPolicyAdministrationRepository,
  ): Promise<ISlaPolicyAdministrationRecord> {
    const normalizedDraft = this.normalizeDraft(draft);
    this.validateDraft(normalizedDraft);
    if (await repository.existsByCode(normalizedDraft.code)) {
      throw new SlaCodeAlreadyExistsError(normalizedDraft.code);
    }
    const version = 1;
    const versionKey = buildSlaCodeVersion(normalizedDraft.code, version);
    if (await repository.existsByVersionKey(versionKey)) {
      throw new SlaCodeVersionConflictError(versionKey);
    }
    return repository.publish({
      ...normalizedDraft,
      id: 0,
      version,
      status: "Published",
    });
  }

  public async createNextVersion(
    sourcePolicyId: number,
    draft: ISlaPolicyDraftInput,
    repository: ISlaPolicyAdministrationRepository,
  ): Promise<ISlaPolicyAdministrationRecord> {
    if (!Number.isInteger(sourcePolicyId) || sourcePolicyId <= 0) {
      throw new Error("sourcePolicyId phải là số nguyên dương.");
    }
    const source = await repository.getById(sourcePolicyId);
    if (!source || source.status !== "Published") {
      throw new Error(
        "Không thể tạo version mới vì SLA nguồn không còn hợp lệ.",
      );
    }
    const code = normalizeSlaCode(source.code);
    const normalizedDraft = this.normalizeDraft({ ...draft, code });
    this.validateDraft(normalizedDraft);
    const [versions, latest] = await Promise.all([
      repository.getVersionsByCode(code),
      repository.getLatestVersionByCode(code),
    ]);
    this.ensureNoPublishedOverlap(
      normalizedDraft,
      versions.filter((item) => item.id !== sourcePolicyId),
    );
    const version = (latest?.version || 0) + 1;
    const versionKey = buildSlaCodeVersion(code, version);
    if (await repository.existsByVersionKey(versionKey)) {
      throw new SlaCodeVersionConflictError(versionKey);
    }
    return repository.publish({
      ...normalizedDraft,
      id: 0,
      version,
      status: "Published",
    });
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

  private normalizeDraft(
    draft: ISlaPolicyDraftInput,
  ): ISlaPolicyDraftInput {
    return { ...draft, code: normalizeSlaCode(draft.code) };
  }

  private ensureNoPublishedOverlap(
    draft: ISlaPolicyDraftInput,
    existing: readonly ISlaPolicyAdministrationRecord[],
  ): void {
    const conflict = existing.some((item) =>
      item.status === "Published" &&
      normalizeSlaCode(item.code) === draft.code &&
      item.priority === draft.priority &&
      this.overlaps(item, draft));
    if (conflict) {
      throw new Error(
        "A Published SLA version already overlaps this effective period and priority.",
      );
    }
  }

  private overlaps(existing: ISlaPolicyAdministrationRecord, candidate: ISlaPolicyDraftInput): boolean { return (!existing.effectiveTo || existing.effectiveTo >= candidate.effectiveFrom) && (!candidate.effectiveTo || candidate.effectiveTo >= existing.effectiveFrom); }
}
