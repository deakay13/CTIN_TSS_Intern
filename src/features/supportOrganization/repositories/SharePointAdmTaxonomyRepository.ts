import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";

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
import type { IAdmTaxonomyRepository } from "./IAdmTaxonomyRepository";

const LISTS = {
  domains: "TSS_Domains",
  specializations: "TSS_Specializations",
  technologies: "TSS_Technologies",
} as const;

const DOMAIN_SELECT = ["Id", "Title", "DomainCode", "EnglishName", "Description", "SortOrder", "IsActive"];
const SPECIALIZATION_SELECT = ["Id", "Title", "SpecializationCode", "DomainId/Id", "DomainId/Title", "Description", "SortOrder", "IsActive"];
const TECHNOLOGY_SELECT = ["Id", "Title", "TechnologyCode", "SpecializationId/Id", "SpecializationId/Title", "Description", "SortOrder", "IsActive"];

export class SharePointAdmTaxonomyRepository extends ListRepository implements IAdmTaxonomyRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getSnapshot(): Promise<IAdmTaxonomySnapshot> {
    const [domains, specializations, technologies] = await Promise.all([
      this.getAllItems<any>(LISTS.domains, { select: DOMAIN_SELECT, orderBy: [{ field: "SortOrder" }, { field: "Title" }] }),
      this.getAllItems<any>(LISTS.specializations, { select: SPECIALIZATION_SELECT, expand: ["DomainId"], orderBy: [{ field: "SortOrder" }, { field: "Title" }] }),
      this.getAllItems<any>(LISTS.technologies, { select: TECHNOLOGY_SELECT, expand: ["SpecializationId"], orderBy: [{ field: "SortOrder" }, { field: "Title" }] }),
    ]);

    return {
      domains: domains.map((item) => this.mapDomain(item)),
      specializations: specializations.map((item) => this.mapSpecialization(item)),
      technologies: technologies.map((item) => this.mapTechnology(item)),
    };
  }

  public async createDomain(draft: IAdmDomainDraft): Promise<IAdmDomain> {
    const created = await this.addItem<any>(LISTS.domains, this.domainCreatePayload(draft));
    return this.getDomainById(this.requiredId(created));
  }

  public async updateDomain(id: number, updates: IAdmDomainUpdate): Promise<IAdmDomain> {
    await this.updateItem(LISTS.domains, id, this.domainUpdatePayload(updates));
    return this.getDomainById(id);
  }

  public async createSpecialization(draft: IAdmSpecializationDraft): Promise<IAdmSpecialization> {
    const created = await this.addItem<any>(LISTS.specializations, this.specializationCreatePayload(draft));
    return this.getSpecializationById(this.requiredId(created));
  }

  public async updateSpecialization(id: number, updates: IAdmSpecializationUpdate): Promise<IAdmSpecialization> {
    await this.updateItem(LISTS.specializations, id, this.specializationUpdatePayload(updates));
    return this.getSpecializationById(id);
  }

  public async createTechnology(draft: IAdmTechnologyDraft): Promise<IAdmTechnology> {
    const created = await this.addItem<any>(LISTS.technologies, this.technologyCreatePayload(draft));
    return this.getTechnologyById(this.requiredId(created));
  }

  public async updateTechnology(id: number, updates: IAdmTechnologyUpdate): Promise<IAdmTechnology> {
    await this.updateItem(LISTS.technologies, id, this.technologyUpdatePayload(updates));
    return this.getTechnologyById(id);
  }

  private async getDomainById(id: number): Promise<IAdmDomain> {
    const item = await this.getItemById<any>(LISTS.domains, id, { select: DOMAIN_SELECT });
    if (!item) throw new Error("Không thể đọc lại Lĩnh vực vừa lưu.");
    return this.mapDomain(item);
  }

  private async getSpecializationById(id: number): Promise<IAdmSpecialization> {
    const item = await this.getItemById<any>(LISTS.specializations, id, { select: SPECIALIZATION_SELECT, expand: ["DomainId"] });
    if (!item) throw new Error("Không thể đọc lại Chuyên môn vừa lưu.");
    return this.mapSpecialization(item);
  }

  private async getTechnologyById(id: number): Promise<IAdmTechnology> {
    const item = await this.getItemById<any>(LISTS.technologies, id, { select: TECHNOLOGY_SELECT, expand: ["SpecializationId"] });
    if (!item) throw new Error("Không thể đọc lại Công nghệ vừa lưu.");
    return this.mapTechnology(item);
  }

  private domainCreatePayload(draft: IAdmDomainDraft): Record<string, unknown> {
    return {
      Title: draft.title.trim(),
      DomainCode: draft.code.trim(),
      EnglishName: draft.englishName?.trim() || "",
      Description: draft.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(draft.sortOrder),
      IsActive: draft.isActive !== false,
    };
  }

  private domainUpdatePayload(updates: IAdmDomainUpdate): Record<string, unknown> {
    return {
      Title: updates.title.trim(),
      EnglishName: updates.englishName?.trim() || "",
      Description: updates.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(updates.sortOrder),
      IsActive: updates.isActive !== false,
    };
  }

  private specializationCreatePayload(draft: IAdmSpecializationDraft): Record<string, unknown> {
    return {
      Title: draft.title.trim(),
      SpecializationCode: draft.code.trim(),
      DomainIdId: Number(draft.domainId),
      Description: draft.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(draft.sortOrder),
      IsActive: draft.isActive !== false,
    };
  }

  private specializationUpdatePayload(updates: IAdmSpecializationUpdate): Record<string, unknown> {
    return {
      Title: updates.title.trim(),
      DomainIdId: Number(updates.domainId),
      Description: updates.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(updates.sortOrder),
      IsActive: updates.isActive !== false,
    };
  }

  private technologyCreatePayload(draft: IAdmTechnologyDraft): Record<string, unknown> {
    return {
      Title: draft.title.trim(),
      TechnologyCode: draft.code.trim(),
      SpecializationIdId: Number(draft.specializationId),
      Description: draft.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(draft.sortOrder),
      IsActive: draft.isActive !== false,
    };
  }

  private technologyUpdatePayload(updates: IAdmTechnologyUpdate): Record<string, unknown> {
    return {
      Title: updates.title.trim(),
      SpecializationIdId: Number(updates.specializationId),
      Description: updates.description?.trim() || "",
      SortOrder: this.normalizeSortOrder(updates.sortOrder),
      IsActive: updates.isActive !== false,
    };
  }

  private mapDomain(item: any): IAdmDomain {
    return {
      id: this.requiredId(item),
      code: this.requiredText(item.DomainCode, "Mã Lĩnh vực"),
      title: this.requiredText(item.Title, "Tên Lĩnh vực"),
      englishName: this.optionalText(item.EnglishName),
      description: this.optionalText(item.Description),
      sortOrder: this.normalizeSortOrder(item.SortOrder),
      isActive: this.normalizeBoolean(item.IsActive),
    };
  }

  private mapSpecialization(item: any): IAdmSpecialization {
    const lookup = item.DomainId;
    return {
      id: this.requiredId(item),
      code: this.requiredText(item.SpecializationCode, "Mã Chuyên môn"),
      title: this.requiredText(item.Title, "Tên Chuyên môn"),
      description: this.optionalText(item.Description),
      sortOrder: this.normalizeSortOrder(item.SortOrder),
      isActive: this.normalizeBoolean(item.IsActive),
      domainId: this.requiredLookupId(lookup, item.DomainIdId, "Lĩnh vực"),
      domainTitle: this.optionalText(lookup?.Title),
    };
  }

  private mapTechnology(item: any): IAdmTechnology {
    const lookup = item.SpecializationId;
    return {
      id: this.requiredId(item),
      code: this.requiredText(item.TechnologyCode, "Mã Công nghệ"),
      title: this.requiredText(item.Title, "Tên Công nghệ"),
      description: this.optionalText(item.Description),
      sortOrder: this.normalizeSortOrder(item.SortOrder),
      isActive: this.normalizeBoolean(item.IsActive),
      specializationId: this.requiredLookupId(lookup, item.SpecializationIdId, "Chuyên môn"),
      specializationTitle: this.optionalText(lookup?.Title),
    };
  }

  private requiredId(item: any): number {
    const id = Number(item?.Id ?? item?.ID);
    if (!Number.isFinite(id) || id <= 0) throw new Error("SharePoint không trả về ID bản ghi taxonomy hợp lệ.");
    return id;
  }

  private requiredLookupId(lookup: any, fallback: unknown, label: string): number {
    const id = Number(lookup?.Id ?? lookup?.ID ?? fallback);
    if (!Number.isFinite(id) || id <= 0) throw new Error(`${label} cha không hợp lệ.`);
    return id;
  }

  private requiredText(value: unknown, label: string): string {
    const text = this.optionalText(value);
    if (!text) throw new Error(`${label} không hợp lệ.`);
    return text;
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private normalizeSortOrder(value: unknown): number {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : 0;
  }
}
