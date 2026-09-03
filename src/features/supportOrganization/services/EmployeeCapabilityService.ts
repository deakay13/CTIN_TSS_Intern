import { PERMISSION_ACTION_CODES } from "../../supportAccess/constants";
import type { IAdmActionAuthorizer } from "../../supportAccess/services/AdmAccessService";
import type {
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityBatchRowDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityProjectPage,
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

  public async getProjectPage(keyword: string, nextLink?: string): Promise<IEmployeeCapabilityProjectPage> {
    this.requireManagePermission();
    return this.repository.getProjectPage(keyword, nextLink);
  }

  public async create(draft: IEmployeeCapabilityDraft): Promise<IEmployeeCapability> {
    this.requireManagePermission();
    EmployeeCapabilityPolicy.validateChoiceValues(draft);
    EmployeeCapabilityPolicy.validateEffectivePeriod(draft.effectiveFrom, draft.effectiveTo);

    const snapshot = await this.withSelectedProject(await this.repository.getSnapshot(), draft.projectId);
    const lineage = EmployeeCapabilityPolicy.validateReferenceLineage(snapshot, draft);
    const capabilityKey = EmployeeCapabilityPolicy.buildCapabilityKey({
      employeeId: draft.employeeId,
      specializationCode: lineage.specialization.code,
      region: draft.region,
      capabilityRole: draft.capabilityRole,
      projectCode: lineage.project?.code,
    });
    if (snapshot.capabilities.some((item) => item.capabilityKey === capabilityKey)) {
      throw new Error("Capability đã tồn tại. Hãy sửa hoặc kích hoạt lại bản ghi hiện có.");
    }
    return this.withDuplicateMessage(() => this.repository.create(draft, capabilityKey));
  }

  public async createMany(batch: IEmployeeCapabilityBatchDraft): Promise<readonly IEmployeeCapability[]> {
    this.requireManagePermission();
    EmployeeCapabilityPolicy.validateBatchChoiceValues(batch);
    EmployeeCapabilityPolicy.validateEffectivePeriod(batch.effectiveFrom, batch.effectiveTo);

    const snapshot = await this.withSelectedProject(await this.repository.getSnapshot(), batch.projectId);
    const lineages = EmployeeCapabilityPolicy.validateBatchReferenceLineage(snapshot, batch);
    const items = batch.rows.map((row, index) => {
      const draft = this.toDraft(batch, row);
      const lineage = lineages[index];
      const capabilityKey = EmployeeCapabilityPolicy.buildCapabilityKey({
        employeeId: draft.employeeId,
        specializationCode: lineage.specialization.code,
        region: draft.region,
        capabilityRole: draft.capabilityRole,
        projectCode: lineage.project?.code,
      });
      return { draft, capabilityKey, specializationTitle: lineage.specialization.title };
    });
    const duplicateTitles = items
      .filter(({ capabilityKey }) => snapshot.capabilities.some((item) => item.capabilityKey === capabilityKey))
      .map(({ specializationTitle }) => specializationTitle);
    if (duplicateTitles.length > 0) {
      throw new Error(`Capability đã tồn tại. Hãy sửa hoặc kích hoạt lại các bản ghi hiện có: ${duplicateTitles.join(", ")}.`);
    }

    return this.withDuplicateMessage(() => this.repository.createMany(items.map(({ draft, capabilityKey }) => ({ draft, capabilityKey }))));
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

  private async withSelectedProject(
    snapshot: IEmployeeCapabilitySnapshot,
    projectId: number | undefined,
  ): Promise<IEmployeeCapabilitySnapshot> {
    if (projectId === undefined || snapshot.projects.some((item) => item.id === projectId)) return snapshot;
    const project = await this.repository.getProjectById(projectId);
    return project ? { ...snapshot, projects: [...snapshot.projects, project] } : snapshot;
  }

  private toDraft(batch: IEmployeeCapabilityBatchDraft, row: IEmployeeCapabilityBatchRowDraft): IEmployeeCapabilityDraft {
    return {
      employeeId: batch.employeeId,
      specializationId: row.specializationId,
      region: batch.region,
      maxSupportLevel: row.maxSupportLevel,
      capabilityRole: row.capabilityRole,
      projectId: batch.projectId,
      effectiveFrom: batch.effectiveFrom,
      effectiveTo: batch.effectiveTo,
      isActive: batch.isActive,
    };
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
