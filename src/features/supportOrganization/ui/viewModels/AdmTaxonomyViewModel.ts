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
import { AdmTaxonomyService } from "../../services/AdmTaxonomyService";
import { toSupportDataAccessMessage } from "@features/supportCore";

export type AdmTaxonomyStatusFilter = "ALL" | "Active" | "Inactive";

const EMPTY_SNAPSHOT: IAdmTaxonomySnapshot = {
  domains: [],
  specializations: [],
  technologies: [],
};

export class AdmTaxonomyViewModel {
  public domains: readonly IAdmDomain[] = [];
  public specializations: readonly IAdmSpecialization[] = [];
  public technologies: readonly IAdmTechnology[] = [];
  public isLoading = false;
  public isSaving = false;
  public changingStatusId?: number;
  public errorMessage?: string;
  public searchQuery = "";
  public statusFilter: AdmTaxonomyStatusFilter = "ALL";

  public constructor(private readonly service: AdmTaxonomyService) {}

  public async load(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    try {
      this.applySnapshot(await this.service.getSnapshot());
    } catch (error) {
      this.errorMessage = this.messageOf(error);
    } finally {
      this.isLoading = false;
    }
  }

  public setSearchQuery(value: string): void {
    this.searchQuery = value;
  }

  public setStatusFilter(value: AdmTaxonomyStatusFilter): void {
    this.statusFilter = value;
  }

  public async saveDomain(draft: IAdmDomainDraft | IAdmDomainUpdate, id?: number): Promise<boolean> {
    return this.save(async () => {
      if (id) await this.service.updateDomain(id, draft as IAdmDomainUpdate);
      else await this.service.createDomain(draft as IAdmDomainDraft);
    });
  }

  public async saveSpecialization(draft: IAdmSpecializationDraft | IAdmSpecializationUpdate, id?: number): Promise<boolean> {
    return this.save(async () => {
      if (id) await this.service.updateSpecialization(id, draft as IAdmSpecializationUpdate);
      else await this.service.createSpecialization(draft as IAdmSpecializationDraft);
    });
  }

  public async saveTechnology(draft: IAdmTechnologyDraft | IAdmTechnologyUpdate, id?: number): Promise<boolean> {
    return this.save(async () => {
      if (id) await this.service.updateTechnology(id, draft as IAdmTechnologyUpdate);
      else await this.service.createTechnology(draft as IAdmTechnologyDraft);
    });
  }

  public async setDomainActive(id: number, isActive: boolean): Promise<boolean> {
    return this.changeStatus(id, () => this.service.setDomainActive(id, isActive));
  }

  public async setSpecializationActive(id: number, isActive: boolean): Promise<boolean> {
    return this.changeStatus(id, () => this.service.setSpecializationActive(id, isActive));
  }

  public async setTechnologyActive(id: number, isActive: boolean): Promise<boolean> {
    return this.changeStatus(id, () => this.service.setTechnologyActive(id, isActive));
  }

  public get hasData(): boolean {
    return this.domains.length + this.specializations.length + this.technologies.length > 0;
  }

  public get filteredDomains(): readonly IAdmDomain[] {
    return this.filter(this.domains);
  }

  public get filteredSpecializations(): readonly IAdmSpecialization[] {
    return this.filter(this.specializations, (item) => item.domainTitle || "");
  }

  public get filteredTechnologies(): readonly IAdmTechnology[] {
    return this.filter(this.technologies, (item) => item.specializationTitle || "");
  }

  private async save(operation: () => Promise<void>): Promise<boolean> {
    this.isSaving = true;
    this.errorMessage = undefined;
    try {
      await operation();
      await this.reloadAfterMutation();
      return !this.errorMessage;
    } catch (error) {
      this.errorMessage = this.messageOf(error);
      return false;
    } finally {
      this.isSaving = false;
    }
  }

  private async changeStatus(id: number, operation: () => Promise<unknown>): Promise<boolean> {
    this.changingStatusId = id;
    this.errorMessage = undefined;
    try {
      await operation();
      await this.reloadAfterMutation();
      return !this.errorMessage;
    } catch (error) {
      this.errorMessage = this.messageOf(error);
      return false;
    } finally {
      this.changingStatusId = undefined;
    }
  }

  private async reloadAfterMutation(): Promise<void> {
    try {
      this.applySnapshot(await this.service.getSnapshot());
    } catch (error) {
      this.errorMessage = this.messageOf(error);
    }
  }

  private applySnapshot(snapshot: IAdmTaxonomySnapshot = EMPTY_SNAPSHOT): void {
    this.domains = snapshot.domains;
    this.specializations = snapshot.specializations;
    this.technologies = snapshot.technologies;
  }

  private filter<T extends { code: string; title: string; isActive: boolean }>(
    records: readonly T[],
    extraText?: (record: T) => string,
  ): readonly T[] {
    const search = this.searchQuery.trim().toLocaleLowerCase();
    return records.filter((record) => {
      if (this.statusFilter !== "ALL" && (record.isActive ? "Active" : "Inactive") !== this.statusFilter) {
        return false;
      }
      if (!search) return true;
      return [record.code, record.title, extraText?.(record) || ""]
        .some((value) => value.toLocaleLowerCase().includes(search));
    });
  }

  private messageOf(error: unknown): string {
    return toSupportDataAccessMessage(error, "Không thể tải danh mục chuyên môn.", "Danh mục chuyên môn");
  }
}
