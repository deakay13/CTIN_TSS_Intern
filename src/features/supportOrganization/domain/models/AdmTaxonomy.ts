export type AdmTaxonomyKind = "domain" | "specialization" | "technology";

export interface IAdmTaxonomyItem {
  readonly id: number;
  readonly code: string;
  readonly title: string;
  readonly description?: string;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface IAdmDomain extends IAdmTaxonomyItem {
  readonly englishName?: string;
}

export interface IAdmSpecialization extends IAdmTaxonomyItem {
  readonly domainId: number;
  readonly domainTitle?: string;
}

export interface IAdmTechnology extends IAdmTaxonomyItem {
  readonly specializationId: number;
  readonly specializationTitle?: string;
}

export interface IAdmTaxonomySnapshot {
  readonly domains: readonly IAdmDomain[];
  readonly specializations: readonly IAdmSpecialization[];
  readonly technologies: readonly IAdmTechnology[];
}

export interface IAdmTaxonomyBaseDraft {
  readonly code: string;
  readonly title: string;
  readonly description?: string;
  readonly sortOrder?: number;
  readonly isActive?: boolean;
}

export interface IAdmDomainDraft extends IAdmTaxonomyBaseDraft {
  readonly englishName?: string;
}

export interface IAdmSpecializationDraft extends IAdmTaxonomyBaseDraft {
  readonly domainId: number;
}

export interface IAdmTechnologyDraft extends IAdmTaxonomyBaseDraft {
  readonly specializationId: number;
}

export type IAdmDomainUpdate = Omit<IAdmDomainDraft, "code">;
export type IAdmSpecializationUpdate = Omit<IAdmSpecializationDraft, "code">;
export type IAdmTechnologyUpdate = Omit<IAdmTechnologyDraft, "code">;

export const ADM_TAXONOMY_KIND_LABELS: Record<AdmTaxonomyKind, string> = {
  domain: "Lĩnh vực",
  specialization: "Chuyên môn",
  technology: "Công nghệ",
};
