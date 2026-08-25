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

export interface IAdmTaxonomyRepository {
  getSnapshot(): Promise<IAdmTaxonomySnapshot>;
  createDomain(draft: IAdmDomainDraft): Promise<IAdmDomain>;
  updateDomain(id: number, updates: IAdmDomainUpdate): Promise<IAdmDomain>;
  createSpecialization(draft: IAdmSpecializationDraft): Promise<IAdmSpecialization>;
  updateSpecialization(id: number, updates: IAdmSpecializationUpdate): Promise<IAdmSpecialization>;
  createTechnology(draft: IAdmTechnologyDraft): Promise<IAdmTechnology>;
  updateTechnology(id: number, updates: IAdmTechnologyUpdate): Promise<IAdmTechnology>;
}
