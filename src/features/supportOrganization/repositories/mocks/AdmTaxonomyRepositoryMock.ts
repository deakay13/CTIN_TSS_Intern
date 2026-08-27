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
} from "../../domain/models/AdmTaxonomy";
import type { IAdmTaxonomyRepository } from "../IAdmTaxonomyRepository";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class AdmTaxonomyRepositoryMock implements IAdmTaxonomyRepository {
  private domains: IAdmDomain[] = [
    { id: 1, code: "SYS", title: "Hạ tầng hệ thống", englishName: "System infrastructure", description: "", sortOrder: 1, isActive: true },
    { id: 2, code: "APP", title: "Ứng dụng nghiệp vụ", englishName: "Business applications", description: "", sortOrder: 2, isActive: true },
  ];

  private specializations: IAdmSpecialization[] = [
    { id: 11, code: "SYS-SRV", title: "Máy chủ và hệ điều hành", description: "", sortOrder: 1, isActive: true, domainId: 1, domainTitle: "Hạ tầng hệ thống" },
    { id: 12, code: "APP-ERP", title: "ERP", description: "", sortOrder: 1, isActive: true, domainId: 2, domainTitle: "Ứng dụng nghiệp vụ" },
  ];

  private technologies: IAdmTechnology[] = [
    { id: 21, code: "SYS-SRV-LINUX", title: "Linux", description: "", sortOrder: 1, isActive: true, specializationId: 11, specializationTitle: "Máy chủ và hệ điều hành" },
    { id: 22, code: "APP-ERP-SAP", title: "SAP", description: "", sortOrder: 1, isActive: true, specializationId: 12, specializationTitle: "ERP" },
  ];

  public async getSnapshot(): Promise<IAdmTaxonomySnapshot> {
    return clone({ domains: this.domains, specializations: this.specializations, technologies: this.technologies });
  }

  public async createDomain(draft: IAdmDomainDraft): Promise<IAdmDomain> {
    const record: IAdmDomain = { id: this.nextId(this.domains), code: draft.code.trim(), title: draft.title.trim(), englishName: draft.englishName?.trim(), description: draft.description?.trim(), sortOrder: Number(draft.sortOrder) || 0, isActive: draft.isActive !== false };
    this.domains.push(record);
    return clone(record);
  }

  public async updateDomain(id: number, updates: IAdmDomainUpdate): Promise<IAdmDomain> {
    const index = this.domains.findIndex((item) => item.id === id);
    if (index < 0) throw new Error("Không tìm thấy Lĩnh vực.");
    const current = this.domains[index];
    const next = { ...current, ...updates, englishName: updates.englishName?.trim(), description: updates.description?.trim(), title: updates.title.trim(), sortOrder: Number(updates.sortOrder) || 0, isActive: updates.isActive !== false };
    this.domains[index] = next;
    return clone(next);
  }

  public async createSpecialization(draft: IAdmSpecializationDraft): Promise<IAdmSpecialization> {
    const domain = this.domains.find((item) => item.id === draft.domainId);
    const record: IAdmSpecialization = { id: this.nextId(this.specializations), code: draft.code.trim(), title: draft.title.trim(), description: draft.description?.trim(), sortOrder: Number(draft.sortOrder) || 0, isActive: draft.isActive !== false, domainId: draft.domainId, domainTitle: domain?.title };
    this.specializations.push(record);
    return clone(record);
  }

  public async updateSpecialization(id: number, updates: IAdmSpecializationUpdate): Promise<IAdmSpecialization> {
    const index = this.specializations.findIndex((item) => item.id === id);
    if (index < 0) throw new Error("Không tìm thấy Chuyên môn.");
    const domain = this.domains.find((item) => item.id === updates.domainId);
    const current = this.specializations[index];
    const next = { ...current, ...updates, title: updates.title.trim(), description: updates.description?.trim(), sortOrder: Number(updates.sortOrder) || 0, isActive: updates.isActive !== false, domainTitle: domain?.title };
    this.specializations[index] = next;
    return clone(next);
  }

  public async createTechnology(draft: IAdmTechnologyDraft): Promise<IAdmTechnology> {
    const specialization = this.specializations.find((item) => item.id === draft.specializationId);
    const record: IAdmTechnology = { id: this.nextId(this.technologies), code: draft.code.trim(), title: draft.title.trim(), description: draft.description?.trim(), sortOrder: Number(draft.sortOrder) || 0, isActive: draft.isActive !== false, specializationId: draft.specializationId, specializationTitle: specialization?.title };
    this.technologies.push(record);
    return clone(record);
  }

  public async updateTechnology(id: number, updates: IAdmTechnologyUpdate): Promise<IAdmTechnology> {
    const index = this.technologies.findIndex((item) => item.id === id);
    if (index < 0) throw new Error("Không tìm thấy Công nghệ.");
    const specialization = this.specializations.find((item) => item.id === updates.specializationId);
    const current = this.technologies[index];
    const next = { ...current, ...updates, title: updates.title.trim(), description: updates.description?.trim(), sortOrder: Number(updates.sortOrder) || 0, isActive: updates.isActive !== false, specializationTitle: specialization?.title };
    this.technologies[index] = next;
    return clone(next);
  }

  private nextId(records: readonly { id: number }[]): number {
    return records.reduce((max, record) => Math.max(max, record.id), 0) + 1;
  }
}
