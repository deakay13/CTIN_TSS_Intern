import type {
  EmployeeCapabilityRegion,
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import { toSupportDataAccessMessage } from "@features/supportCore";

export type EmployeeCapabilityStatusFilter = "ALL" | "Active" | "Inactive";

const EMPTY_SNAPSHOT: IEmployeeCapabilitySnapshot = {
  capabilities: [],
  employees: [],
  domains: [],
  specializations: [],
  projects: [],
};

export class EmployeeCapabilityViewModel {
  public snapshot: IEmployeeCapabilitySnapshot = EMPTY_SNAPSHOT;
  public isLoading = false;
  public isSaving = false;
  public isRefreshing = false;
  public changingStatusId?: number;
  public errorMessage?: string;
  public refreshErrorMessage?: string;
  public searchQuery = "";
  public domainFilterId?: number;
  public specializationFilterId?: number;
  public regionFilter?: EmployeeCapabilityRegion;
  public statusFilter: EmployeeCapabilityStatusFilter = "ALL";

  public constructor(private readonly service: EmployeeCapabilityService) {}

  public async load(): Promise<void> {
    this.isLoading = true;
    this.errorMessage = undefined;
    this.refreshErrorMessage = undefined;
    try {
      this.snapshot = await this.service.getSnapshot();
    } catch (error) {
      this.errorMessage = this.messageOf(error, "Không thể tải ma trận năng lực.");
    } finally {
      this.isLoading = false;
    }
  }

  public async retry(): Promise<void> {
    await this.load();
  }

  public setSearchQuery(value: string): void {
    this.searchQuery = value;
  }

  public setDomainFilterId(value?: number): void {
    this.domainFilterId = value;
    if (value !== undefined && this.specializationFilterId !== undefined) {
      const specialization = this.snapshot.specializations.find((item) => item.id === this.specializationFilterId);
      if (!specialization || specialization.domainId !== value) this.specializationFilterId = undefined;
    }
  }

  public setSpecializationFilterId(value?: number): void {
    this.specializationFilterId = value;
  }

  public setRegionFilter(value?: EmployeeCapabilityRegion): void { this.regionFilter = value; }
  public setStatusFilter(value: EmployeeCapabilityStatusFilter): void { this.statusFilter = value; }

  public async save(draft: IEmployeeCapabilityDraft, id?: number): Promise<boolean> {
    this.isSaving = true;
    this.errorMessage = undefined;
    this.refreshErrorMessage = undefined;
    try {
      if (id !== undefined) await this.service.update(id, draft);
      else await this.service.create(draft);
      await this.reloadAfterMutation();
      return true;
    } catch (error) {
      this.errorMessage = this.messageOf(error, "Không thể lưu năng lực.");
      return false;
    } finally {
      this.isSaving = false;
    }
  }

  public async saveBatch(draft: IEmployeeCapabilityBatchDraft): Promise<boolean> {
    this.isSaving = true;
    this.errorMessage = undefined;
    this.refreshErrorMessage = undefined;
    try {
      await this.service.createMany(draft);
      await this.reloadAfterMutation();
      return true;
    } catch (error) {
      this.errorMessage = this.messageOf(error, "Không thể lưu năng lực.");
      return false;
    } finally {
      this.isSaving = false;
    }
  }

  public async importMany(drafts: readonly IEmployeeCapabilityDraft[]): Promise<number | undefined> {
    this.isSaving = true;
    this.errorMessage = undefined;
    this.refreshErrorMessage = undefined;
    try {
      const created = await this.service.importMany(drafts);
      await this.reloadAfterMutation();
      return created.length;
    } catch (error) {
      this.errorMessage = this.messageOf(error, "Không thể nhập năng lực từ Excel.");
      return undefined;
    } finally {
      this.isSaving = false;
    }
  }

  public async setActive(id: number, isActive: boolean): Promise<boolean> {
    this.changingStatusId = id;
    this.errorMessage = undefined;
    this.refreshErrorMessage = undefined;
    try {
      await this.service.setActive(id, isActive);
      await this.reloadAfterMutation();
      return true;
    } catch (error) {
      this.errorMessage = this.messageOf(error, "Không thể cập nhật trạng thái năng lực.");
      return false;
    } finally {
      this.changingStatusId = undefined;
    }
  }

  public get filteredCapabilities(): readonly IEmployeeCapability[] {
    const search = this.searchQuery.trim().toLocaleLowerCase();
    return this.snapshot.capabilities.filter((capability) => {
      if (this.domainFilterId !== undefined && capability.domainId !== this.domainFilterId) return false;
      if (this.specializationFilterId !== undefined && capability.specializationId !== this.specializationFilterId) return false;
      if (this.regionFilter && capability.region !== this.regionFilter) return false;
      if (this.statusFilter !== "ALL" && (capability.isActive ? "Active" : "Inactive") !== this.statusFilter) return false;
      if (!search) return true;
      return [capability.employeeTitle, capability.domainTitle, capability.specializationCode, capability.specializationTitle,
        capability.technologyTitle, capability.technologyCode]
        .some((value) => value?.toLocaleLowerCase().includes(search));
    });
  }

  public async retryRefresh(): Promise<boolean> {
    this.isRefreshing = true;
    this.refreshErrorMessage = undefined;
    try {
      this.snapshot = await this.service.getSnapshot();
      return true;
    } catch (error) {
      this.refreshErrorMessage = this.messageOf(
        error,
        "Không thể tải lại ma trận năng lực.",
      );
      return false;
    } finally {
      this.isRefreshing = false;
    }
  }

  private async reloadAfterMutation(): Promise<void> {
    try {
      this.snapshot = await this.service.getSnapshot();
    } catch (error) {
      const detail = this.messageOf(error, "Không thể tải lại ma trận năng lực.");
      this.refreshErrorMessage = "Đã lưu năng lực nhưng chưa thể làm mới dữ liệu. " + detail;
    }
  }

  private messageOf(error: unknown, fallback: string): string {
    return toSupportDataAccessMessage(error, fallback, "Nhóm và năng lực");
  }
}
