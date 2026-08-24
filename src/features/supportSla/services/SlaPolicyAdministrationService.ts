import type { ISlaPolicyAdministrationRepository } from "../integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
  ISlaPublishCommand,
  SlaPolicyLifecycleStatus,
  ISlaWarningPolicyDefinition,
} from "../models/ISlaPolicyAdministration";
import {
  normalizeSlaCode,
  SlaCodeAlreadyExistsError,
} from "./SlaCodePolicy";
import {
  doSlaEffectivePeriodsOverlap,
  validateSlaEffectivePeriod,
} from "./SlaEffectivePeriodPolicy";

const TARGET_FIELDS = ["responseMinutes", "onsiteMinutes", "workaroundMinutes", "resolutionMinutes"] as const;

/** Pure rules for Phase 02; repositories call this before persisting a draft or publish version. */
export default class SlaPolicyAdministrationService {
  public validateDraft(input: ISlaPolicyDraftInput): void {
    if (!input.code.trim()) throw new Error("Vui lòng nhập mã SLA.");
    validateSlaEffectivePeriod(input.effectiveFrom, input.effectiveTo);
    TARGET_FIELDS.forEach((field) => { const value = input[field]; if (field === "responseMinutes" || value !== undefined) this.ensurePositive(value as number, field); });
    if (input.calendarType === "BusinessHours" && (!input.businessCalendarId || input.businessCalendarId <= 0)) throw new Error("SLA theo lịch chính sách cần một lịch chính sách đang hoạt động.");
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
      revisionLabel: source.revisionLabel,
      version: source.version,
      etag: source.etag,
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
    return repository.publish({
      ...normalizedDraft,
      id: 0,
      revisionLabel: "pending",
      version: 0,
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
    const versions = await repository.getVersionsByCode(code);
    this.ensureNoPublishedOverlap(
      normalizedDraft,
      versions.filter((item) => item.id !== sourcePolicyId),
    );
    // SharePoint owns the revision sequence. Updating the stable item creates
    // the next VersionLabel and preserves prior field snapshots in /versions.
    return repository.updateDraft({
      ...normalizedDraft,
      id: source.id,
      revisionLabel: source.revisionLabel,
      version: source.version,
      etag: source.etag,
      status: normalizedDraft.status,
    });
  }

  public validateWarning(policy: Omit<ISlaWarningPolicyDefinition, "id">): void {
    if (!Number.isInteger(policy.thresholdMinutes) || policy.thresholdMinutes <= 0) {
      throw new Error("Ngưỡng cảnh báo phải là số phút nguyên dương.");
    }
    if (!policy.recipientTargets.length) {
      throw new Error("Vui lòng chọn ít nhất một đối tượng nhận cảnh báo.");
    }
    if (policy.action === "Leadership" && policy.recipientTargets.indexOf("Leadership") < 0) {
      throw new Error("Cảnh báo cấp Lãnh đạo phải có đối tượng nhận là Lãnh đạo.");
    }
    if (policy.action !== "Leadership" && policy.recipientTargets.indexOf("Leadership") >= 0) {
      throw new Error("Đối tượng Lãnh đạo chỉ được dùng cho hành động chuyển cấp Lãnh đạo.");
    }
    if (policy.notificationChannels.length !== 1) {
      throw new Error("Vui lòng chọn đúng một kênh thông báo.");
    }
  }

  private ensurePositive(value: number, field: string): void { if (!Number.isFinite(value) || value <= 0) throw new Error(`${field} phải lớn hơn 0.`); }

  private normalizeDraft(
    draft: ISlaPolicyDraftInput,
  ): ISlaPolicyDraftInput & { status: SlaPolicyLifecycleStatus } {
    const code = normalizeSlaCode(draft.code);
    const effectivePeriod = validateSlaEffectivePeriod(
      draft.effectiveFrom,
      draft.effectiveTo,
    );
    return {
      ...draft,
      ...effectivePeriod,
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
      this.overlaps(item, draft));
    if (conflict) {
      throw new Error(
        "A Published SLA version already overlaps this effective period.",
      );
    }
  }

  private overlaps(
    existing: ISlaPolicyAdministrationRecord,
    candidate: ISlaPolicyDraftInput,
  ): boolean {
    return doSlaEffectivePeriodsOverlap(
      existing.effectiveFrom,
      existing.effectiveTo,
      candidate.effectiveFrom,
      candidate.effectiveTo,
    );
  }
}
