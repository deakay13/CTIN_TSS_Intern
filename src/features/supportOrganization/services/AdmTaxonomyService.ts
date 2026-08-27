import { PERMISSION_ACTION_CODES } from "../../supportAccess/constants";
import type { IAdmActionAuthorizer } from "../../supportAccess/services/AdmAccessService";
import {
  assertActiveParent,
  assertCanDeactivate,
  assertUniqueCode,
} from "../domain/policies/AdmTaxonomyPolicy";
import type {
  IAdmDomain,
  IAdmDomainDraft,
  IAdmDomainUpdate,
  IAdmSpecialization,
  IAdmSpecializationDraft,
  IAdmSpecializationUpdate,
  IAdmTaxonomySnapshot,
  IAdmTechnology,
  IAdmTechnologyDraft,
  IAdmTechnologyUpdate,
} from "../domain/models/AdmTaxonomy";
import type { IAdmTaxonomyRepository } from "../repositories/IAdmTaxonomyRepository";

export class AdmTaxonomyService {
  public constructor(
    private readonly repository: IAdmTaxonomyRepository,
    private readonly authorizer?: IAdmActionAuthorizer,
  ) {}

  public async getSnapshot(): Promise<IAdmTaxonomySnapshot> {
    this.requireManagePermission();
    return this.repository.getSnapshot();
  }

  public async createDomain(draft: IAdmDomainDraft): Promise<IAdmDomain> {
    this.requireManagePermission();
    const normalized = this.normalizeDomainDraft(draft);
    const snapshot = await this.repository.getSnapshot();
    assertUniqueCode(normalized.code, snapshot.domains, "Lĩnh vực");
    return this.createWithDuplicateMessage("Lĩnh vực", () => this.repository.createDomain(normalized));
  }

  public async updateDomain(id: number, updates: IAdmDomainUpdate): Promise<IAdmDomain> {
    this.requireManagePermission();
    const normalized = this.normalizeDomainUpdate(updates);
    const snapshot = await this.repository.getSnapshot();
    const current = this.findDomain(snapshot, id);
    if (current.isActive && !normalized.isActive) {
      assertCanDeactivate("domain", id, snapshot.specializations, snapshot.technologies);
    }
    return this.repository.updateDomain(id, normalized);
  }

  public async createSpecialization(draft: IAdmSpecializationDraft): Promise<IAdmSpecialization> {
    this.requireManagePermission();
    const normalized = this.normalizeSpecializationDraft(draft);
    const snapshot = await this.repository.getSnapshot();
    assertUniqueCode(normalized.code, snapshot.specializations, "Chuyên môn");
    assertActiveParent(normalized.domainId, snapshot.domains, "Lĩnh vực");
    return this.createWithDuplicateMessage("Chuyên môn", () => this.repository.createSpecialization(normalized));
  }

  public async updateSpecialization(id: number, updates: IAdmSpecializationUpdate): Promise<IAdmSpecialization> {
    this.requireManagePermission();
    const normalized = this.normalizeSpecializationUpdate(updates);
    const snapshot = await this.repository.getSnapshot();
    const current = this.findSpecialization(snapshot, id);
    assertActiveParent(normalized.domainId, snapshot.domains, "Lĩnh vực");
    if (current.isActive && !normalized.isActive) {
      assertCanDeactivate("specialization", id, snapshot.specializations, snapshot.technologies);
    }
    return this.repository.updateSpecialization(id, normalized);
  }

  public async createTechnology(draft: IAdmTechnologyDraft): Promise<IAdmTechnology> {
    this.requireManagePermission();
    const normalized = this.normalizeTechnologyDraft(draft);
    const snapshot = await this.repository.getSnapshot();
    assertUniqueCode(normalized.code, snapshot.technologies, "Công nghệ");
    assertActiveParent(normalized.specializationId, snapshot.specializations, "Chuyên môn");
    return this.createWithDuplicateMessage("Công nghệ", () => this.repository.createTechnology(normalized));
  }

  public async updateTechnology(id: number, updates: IAdmTechnologyUpdate): Promise<IAdmTechnology> {
    this.requireManagePermission();
    const normalized = this.normalizeTechnologyUpdate(updates);
    const snapshot = await this.repository.getSnapshot();
    this.findTechnology(snapshot, id);
    assertActiveParent(normalized.specializationId, snapshot.specializations, "Chuyên môn");
    return this.repository.updateTechnology(id, normalized);
  }

  public async setDomainActive(id: number, isActive: boolean): Promise<IAdmDomain> {
    const snapshot = await this.getSnapshot();
    const current = this.findDomain(snapshot, id);
    return this.updateDomain(id, {
      title: current.title,
      englishName: current.englishName,
      description: current.description,
      sortOrder: current.sortOrder,
      isActive,
    });
  }

  public async setSpecializationActive(id: number, isActive: boolean): Promise<IAdmSpecialization> {
    const snapshot = await this.getSnapshot();
    const current = this.findSpecialization(snapshot, id);
    return this.updateSpecialization(id, {
      title: current.title,
      domainId: current.domainId,
      description: current.description,
      sortOrder: current.sortOrder,
      isActive,
    });
  }

  public async setTechnologyActive(id: number, isActive: boolean): Promise<IAdmTechnology> {
    const snapshot = await this.getSnapshot();
    const current = this.findTechnology(snapshot, id);
    return this.updateTechnology(id, {
      title: current.title,
      specializationId: current.specializationId,
      description: current.description,
      sortOrder: current.sortOrder,
      isActive,
    });
  }

  private requireManagePermission(): void {
    this.authorizer?.require(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
  }

  private normalizeDomainDraft(draft: IAdmDomainDraft): IAdmDomainDraft {
    return { ...this.normalizeBaseDraft(draft, "Lĩnh vực"), englishName: draft.englishName?.trim() };
  }

  private normalizeDomainUpdate(draft: IAdmDomainUpdate): IAdmDomainUpdate {
    return { ...this.normalizeBaseUpdate(draft, "Lĩnh vực"), englishName: draft.englishName?.trim() };
  }

  private normalizeSpecializationDraft(draft: IAdmSpecializationDraft): IAdmSpecializationDraft {
    return { ...this.normalizeBaseDraft(draft, "Chuyên môn"), domainId: this.requiredId(draft.domainId, "Lĩnh vực") };
  }

  private normalizeSpecializationUpdate(draft: IAdmSpecializationUpdate): IAdmSpecializationUpdate {
    return { ...this.normalizeBaseUpdate(draft, "Chuyên môn"), domainId: this.requiredId(draft.domainId, "Lĩnh vực") };
  }

  private normalizeTechnologyDraft(draft: IAdmTechnologyDraft): IAdmTechnologyDraft {
    return { ...this.normalizeBaseDraft(draft, "Công nghệ"), specializationId: this.requiredId(draft.specializationId, "Chuyên môn") };
  }

  private normalizeTechnologyUpdate(draft: IAdmTechnologyUpdate): IAdmTechnologyUpdate {
    return { ...this.normalizeBaseUpdate(draft, "Công nghệ"), specializationId: this.requiredId(draft.specializationId, "Chuyên môn") };
  }

  private normalizeBaseDraft<T extends { code: string; title: string; description?: string; sortOrder?: number; isActive?: boolean }>(
    draft: T,
    label: string,
  ): T {
    const code = draft.code?.trim();
    if (!code) throw new Error(`Vui lòng nhập Mã ${label}.`);
    return { ...this.normalizeBaseUpdate(draft, label), code } as T;
  }

  private normalizeBaseUpdate<T extends { title: string; description?: string; sortOrder?: number; isActive?: boolean }>(
    draft: T,
    label: string,
  ): T {
    const title = draft.title?.trim();
    if (!title) throw new Error(`Vui lòng nhập Tên ${label}.`);
    const sortOrder = Number(draft.sortOrder ?? 0);
    if (!Number.isFinite(sortOrder) || sortOrder < 0) {
      throw new Error(`Thứ tự hiển thị của ${label} phải là số không âm.`);
    }
    return {
      ...draft,
      title,
      description: draft.description?.trim() || undefined,
      sortOrder: Math.trunc(sortOrder),
      isActive: draft.isActive !== false,
    } as T;
  }

  private requiredId(value: number, label: string): number {
    const id = Number(value);
    if (!Number.isFinite(id) || id <= 0) throw new Error(`Vui lòng chọn ${label}.`);
    return id;
  }

  private findDomain(snapshot: IAdmTaxonomySnapshot, id: number): IAdmDomain {
    const item = snapshot.domains.find((entry) => entry.id === id);
    if (!item) throw new Error("Không tìm thấy Lĩnh vực.");
    return item;
  }

  private findSpecialization(snapshot: IAdmTaxonomySnapshot, id: number): IAdmSpecialization {
    const item = snapshot.specializations.find((entry) => entry.id === id);
    if (!item) throw new Error("Không tìm thấy Chuyên môn.");
    return item;
  }

  private findTechnology(snapshot: IAdmTaxonomySnapshot, id: number): IAdmTechnology {
    const item = snapshot.technologies.find((entry) => entry.id === id);
    if (!item) throw new Error("Không tìm thấy Công nghệ.");
    return item;
  }

  private async createWithDuplicateMessage<T>(label: string, operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/duplicate|unique|already exists|đã tồn tại/i.test(message)) {
        throw new Error(`Mã ${label} đã tồn tại.`);
      }
      throw error;
    }
  }
}
