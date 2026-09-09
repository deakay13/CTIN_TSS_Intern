import { PERMISSION_ACTION_CODES } from "../../supportAccess/constants";
import type { IAdmActionAuthorizer } from "../../supportAccess/services/AdmAccessService";
import type {
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityBatchRowDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "../domain/models/EmployeeCapability";
import { EmployeeCapabilityPolicy } from "../domain/policies/EmployeeCapabilityPolicy";
import type { IEmployeeCapabilityRepository } from "../repositories/IEmployeeCapabilityRepository";

export class EmployeeCapabilityService {
  public constructor(
    private readonly repository: IEmployeeCapabilityRepository,
    private readonly authorizer?: IAdmActionAuthorizer,
  ) {}

  public async getSnapshot(): Promise<IEmployeeCapabilitySnapshot> {
    this.requireManagePermission();
    return this.repository.getSnapshot();
  }

  public async create(draft: IEmployeeCapabilityDraft): Promise<IEmployeeCapability> {
    this.requireManagePermission();
    EmployeeCapabilityPolicy.validateChoiceValues(draft);
    EmployeeCapabilityPolicy.validateEffectivePeriod(draft.effectiveFrom, draft.effectiveTo);

    const snapshot = await this.repository.getSnapshot();
    const lineage = EmployeeCapabilityPolicy.validateReferenceLineage(snapshot, draft);
    const capabilityKey = EmployeeCapabilityPolicy.buildCapabilityKey({
      employeeId: draft.employeeId,
      domainId: lineage.domain.id,
      specializationCode: lineage.specialization?.code,
      technologyId: lineage.technology?.id,
      region: draft.region,
    });
    if (snapshot.capabilities.some((item) => this.hasSameIdentity(item, draft))) {
      throw new Error("Capability đã tồn tại. Hãy sửa hoặc kích hoạt lại bản ghi hiện có.");
    }
    return this.withDuplicateMessage(() => this.repository.create({ ...draft, domainId: lineage.domain.id }, capabilityKey));
  }

  public async createMany(batch: IEmployeeCapabilityBatchDraft): Promise<readonly IEmployeeCapability[]> {
    this.requireManagePermission();
    EmployeeCapabilityPolicy.validateBatchChoiceValues(batch);
    EmployeeCapabilityPolicy.validateEffectivePeriod(batch.effectiveFrom, batch.effectiveTo);

    const snapshot = await this.repository.getSnapshot();
    const lineages = EmployeeCapabilityPolicy.validateBatchReferenceLineage(snapshot, batch);
    const items = batch.rows.map((row, index) => {
      const draft = this.toDraft(batch, row);
      const lineage = lineages[index];
      const capabilityKey = EmployeeCapabilityPolicy.buildCapabilityKey({
        employeeId: draft.employeeId,
        domainId: lineage.domain.id,
        specializationCode: lineage.specialization?.code,
        technologyId: lineage.technology?.id,
        region: draft.region,
      });
      return { draft, capabilityKey, specializationTitle: lineage.technology?.title || lineage.specialization?.title || lineage.domain.title };
    });
    const duplicateTitles = items
      .filter(({ draft: itemDraft }) => snapshot.capabilities.some((item) => this.hasSameIdentity(item, itemDraft)))
      .map(({ specializationTitle }) => specializationTitle);
    if (duplicateTitles.length > 0) {
      throw new Error(`Capability đã tồn tại. Hãy sửa hoặc kích hoạt lại các bản ghi hiện có: ${duplicateTitles.join(", ")}.`);
    }

    return this.withDuplicateMessage(() => this.repository.createMany(items.map(({ draft, capabilityKey }) => ({ draft, capabilityKey }))));
  }

  public async importMany(drafts: readonly IEmployeeCapabilityDraft[]): Promise<readonly IEmployeeCapability[]> {
    this.requireManagePermission();
    if (!drafts.length) return [];

    const snapshot = await this.repository.getSnapshot();
    const identities = new Set(snapshot.capabilities.map((item) => this.identityOf(item)));
    const items: Array<{ draft: IEmployeeCapabilityDraft; capabilityKey: string }> = [];
    drafts.forEach((draft) => {
      EmployeeCapabilityPolicy.validateChoiceValues(draft);
      EmployeeCapabilityPolicy.validateEffectivePeriod(draft.effectiveFrom, draft.effectiveTo);
      const lineage = EmployeeCapabilityPolicy.validateReferenceLineage(snapshot, draft);
      const normalizedDraft: IEmployeeCapabilityDraft = { ...draft, domainId: lineage.domain.id };
      const identity = this.identityOf(normalizedDraft);
      if (identities.has(identity)) return;
      identities.add(identity);
      items.push({
        draft: normalizedDraft,
        capabilityKey: EmployeeCapabilityPolicy.buildCapabilityKey({
          employeeId: normalizedDraft.employeeId,
          domainId: lineage.domain.id,
          specializationCode: lineage.specialization?.code,
          technologyId: lineage.technology?.id,
          region: normalizedDraft.region,
        }),
      });
    });
    if (!items.length) return [];
    return this.withDuplicateMessage(() => this.repository.createMany(items));
  }

  public async update(id: number, draft: IEmployeeCapabilityDraft): Promise<IEmployeeCapability> {
    this.requireManagePermission();
    EmployeeCapabilityPolicy.validateChoiceValues(draft);
    EmployeeCapabilityPolicy.validateEffectivePeriod(draft.effectiveFrom, draft.effectiveTo);

    const snapshot = await this.repository.getSnapshot();
    const current = this.findCapability(snapshot, id);
    EmployeeCapabilityPolicy.validateUpdateIdentity(current, draft);
    return this.withDuplicateMessage(() => this.repository.update(id, {
      maxSupportLevel: draft.maxSupportLevel,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: draft.effectiveTo,
      isActive: draft.isActive,
    }));
  }

  public async setActive(id: number, isActive: boolean): Promise<IEmployeeCapability> {
    this.requireManagePermission();
    const snapshot = await this.repository.getSnapshot();
    const current = this.findCapability(snapshot, id);
    return this.withDuplicateMessage(() => this.repository.update(id, {
      maxSupportLevel: current.maxSupportLevel,
      effectiveFrom: current.effectiveFrom,
      effectiveTo: current.effectiveTo,
      isActive,
    }));
  }

  private requireManagePermission(): void {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
  }

  private findCapability(snapshot: IEmployeeCapabilitySnapshot, id: number): IEmployeeCapability {
    const capability = snapshot.capabilities.find((item) => item.id === Number(id));
    if (!capability) throw new Error("Không tìm thấy năng lực cần cập nhật.");
    return capability;
  }

  private toDraft(batch: IEmployeeCapabilityBatchDraft, row: IEmployeeCapabilityBatchRowDraft): IEmployeeCapabilityDraft {
    return {
      employeeId: batch.employeeId,
      domainId: row.domainId,
      specializationId: row.specializationId,
      technologyId: row.technologyId,
      region: batch.region,
      maxSupportLevel: row.maxSupportLevel,
      effectiveFrom: batch.effectiveFrom,
      effectiveTo: batch.effectiveTo,
      isActive: batch.isActive,
    };
  }

  private hasSameIdentity(existing: IEmployeeCapability, draft: IEmployeeCapabilityDraft): boolean {
    return existing.employeeId === draft.employeeId
      && existing.specializationId === draft.specializationId
      && existing.technologyId === draft.technologyId
      && (draft.domainId === undefined || existing.domainId === draft.domainId)
      && existing.region === draft.region;
  }

  private identityOf(draft: IEmployeeCapabilityDraft): string {
    return [draft.employeeId, draft.domainId ?? "", draft.specializationId ?? "", draft.technologyId ?? "", draft.region].join("|");
  }

  private async withDuplicateMessage<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/duplicate|unique|already exists|đã tồn tại|constraint/i.test(message)) {
        throw new Error("Capability đã tồn tại. Hãy sửa hoặc kích hoạt lại bản ghi hiện có.");
      }
      throw error;
    }
  }
}
