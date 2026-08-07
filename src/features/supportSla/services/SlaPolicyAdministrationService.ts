import type { ISlaPolicyAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
  SlaPolicyLifecycleStatus,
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
    if (!input.code.trim()) throw new Error("Vui lòng nhập mã SLA.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom)) throw new Error("Ngày hiệu lực phải có định dạng YYYY-MM-DD.");
    if (input.effectiveTo && (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveTo) || input.effectiveTo < input.effectiveFrom)) throw new Error("Ngày hết hiệu lực phải từ ngày hiệu lực trở đi.");
    if (!Number.isInteger(input.priority) || input.priority <= 0) throw new Error("Độ ưu tiên phải là số nguyên dương.");
    TARGET_FIELDS.forEach((field) => { const value = input[field]; if (field === "responseMinutes" || value !== undefined) this.ensurePositive(value as number, field); });
    if (input.calendarType === "BusinessHours" && (!input.businessCalendarId || input.businessCalendarId <= 0)) throw new Error("SLA theo giờ làm việc cần một lịch làm việc đang hoạt động.");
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
      status: normalizedDraft.status,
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
    if (command.intent === "UpdateDraft") {
      if (!command.sourcePolicyId) {
        throw new Error("UpdateDraft yêu cầu sourcePolicyId.");
      }
      return this.updateDraft(command.sourcePolicyId, command.draft, repository);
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

  public async updateDraft(
    sourcePolicyId: number,
    draft: ISlaPolicyDraftInput,
    repository: ISlaPolicyAdministrationRepository,
  ): Promise<ISlaPolicyAdministrationRecord> {
    if (!Number.isInteger(sourcePolicyId) || sourcePolicyId <= 0) {
      throw new Error("sourcePolicyId phải là số nguyên dương.");
    }
    const source = await repository.getById(sourcePolicyId);
    if (!source || source.status !== "Draft") {
      throw new Error("Chỉ SLA Draft mới được cập nhật trên item hiện tại.");
    }
    const normalizedDraft = this.normalizeDraft({ ...draft, code: source.code });
    this.validateDraft(normalizedDraft);
    this.ensureNoPublishedOverlap(
      normalizedDraft,
      (await repository.getVersionsByCode(source.code)).filter(
        (item) => item.id !== sourcePolicyId,
      ),
    );
    // Drafts are the only mutable catalog rows. Keep the same version and
    // update the item in place. Preserve the status selected in the form so a
    // Draft can be published without silently being written back as Draft.
    return repository.updateDraft({
      ...normalizedDraft,
      id: source.id,
      version: source.version,
      status: normalizedDraft.status,
    });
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
      status: normalizedDraft.status,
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
    if (!source || source.status === "Archived") {
      throw new Error(
        "Không thể cập nhật: SLA nguồn không còn hợp lệ hoặc đã Archived.",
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
    // Published versions are immutable. Creating the next version must append
    // a new SharePoint item instead of updating the source row in place.
    return repository.publish({
      ...normalizedDraft,
      id: 0,
      version,
      status: normalizedDraft.status,
    });
  }

  public validateWarning(policy: Omit<ISlaWarningPolicyDefinition, "id">): void {
    const hasPercent = policy.thresholdPercent !== undefined;
    const hasMinutes = policy.thresholdMinutes !== undefined;
    if (hasPercent === hasMinutes) throw new Error("Chính sách cảnh báo phải có đúng một ngưỡng theo phần trăm hoặc số phút.");
    if (hasPercent && (policy.thresholdPercent! <= 0 || policy.thresholdPercent! > 100)) throw new Error("Ngưỡng phần trăm cảnh báo phải lớn hơn 0 và không vượt quá 100.");
    if (hasMinutes && policy.thresholdMinutes! <= 0) throw new Error("Thời lượng cảnh báo phải là số dương.");
  }

  private ensurePositive(value: number, field: string): void { if (!Number.isFinite(value) || value <= 0) throw new Error(`${field} phải lớn hơn 0.`); }

  private normalizeDraft(
    draft: ISlaPolicyDraftInput,
  ): ISlaPolicyDraftInput & { status: SlaPolicyLifecycleStatus } {
    const code = normalizeSlaCode(draft.code);
    return {
      ...draft,
      code,
      // SharePoint keeps Title as the technical display value; there is no
      // separate SLA-name field in the current list schema.
      name: code,
      status: draft.status || "Published",
    };
  }

  private ensureNoPublishedOverlap(
    draft: ISlaPolicyDraftInput & { status?: SlaPolicyLifecycleStatus },
    existing: readonly ISlaPolicyAdministrationRecord[],
  ): void {
    if (draft.status !== "Published") return;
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
