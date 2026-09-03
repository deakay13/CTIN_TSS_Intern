import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  EmployeeCapabilityLevel,
  EmployeeCapabilityRegion,
  EmployeeCapabilityRole,
  IEmployeeCapability,
  IEmployeeCapabilityCreateInput,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityEmployeeReference,
  IEmployeeCapabilityMutableFields,
  IEmployeeCapabilityProjectPage,
  IEmployeeCapabilityProjectReference,
  IEmployeeCapabilitySnapshot,
  IEmployeeCapabilitySpecializationReference,
} from "../domain/models/EmployeeCapability";
import type { IEmployeeCapabilityRepository } from "./IEmployeeCapabilityRepository";

const LISTS = {
  capabilities: "TSS_EmployeeCapabilities",
  employees: "TSS_Employees",
  domains: "TSS_Domains",
  specializations: "TSS_Specializations",
  projects: "TSS_Projects",
} as const;

const CAPABILITY_SELECT = [
  "Id", "Title", "CapabilityKey",
  "EmployeeId/Id", "EmployeeId/Title",
  "SpecializationId/Id", "SpecializationId/Title",
  "ProjectId/Id", "ProjectId/Title",
  "Region", "MaxSupportLevel", "CapabilityRole", "IsActive", "EffectiveFrom", "EffectiveTo",
];
const EMPLOYEE_SELECT = ["Id", "Title", "EmployeeKey", "IsTssActive"];
const DOMAIN_SELECT = ["Id", "Title", "IsActive"];
const SPECIALIZATION_SELECT = ["Id", "Title", "SpecializationCode", "DomainId/Id", "DomainId/Title", "IsActive"];
const PROJECT_SELECT = ["Id", "Title", "ProjectCode", "ProjectName", "IsActive"];
const PROJECT_PAGE_SIZE = 50;
const PROJECT_REFERENCE_BATCH_SIZE = 50;

export class SharePointEmployeeCapabilityRepository extends ListRepository implements IEmployeeCapabilityRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getSnapshot(): Promise<IEmployeeCapabilitySnapshot> {
    const [capabilityItems, employeeItems, domainItems, specializationItems] = await Promise.all([
      this.getAllItems<any>(LISTS.capabilities, {
        select: CAPABILITY_SELECT,
        expand: ["EmployeeId", "SpecializationId", "ProjectId"],
        orderBy: [{ field: "Id", ascending: false }],
      }),
      this.getAllItems<any>(LISTS.employees, { select: EMPLOYEE_SELECT, orderBy: [{ field: "Title" }] }),
      this.getAllItems<any>(LISTS.domains, { select: DOMAIN_SELECT, orderBy: [{ field: "Title" }] }),
      this.getAllItems<any>(LISTS.specializations, {
        select: SPECIALIZATION_SELECT,
        expand: ["DomainId"],
        orderBy: [{ field: "Title" }],
      }),
    ]);
    const projectItems = await this.getReferencedProjectItems(capabilityItems);

    const employees = employeeItems.map((item) => this.mapEmployee(item));
    const domains = domainItems.map((item) => ({
      id: this.requiredId(item, "Lĩnh vực"),
      title: this.requiredText(item.Title, "Tên Lĩnh vực"),
      isActive: this.normalizeActivity(item.IsActive),
    }));
    const specializations = specializationItems.map((item) => this.mapSpecialization(item));
    const projects = projectItems.map((item) => this.mapProject(item));
    const references = { employees, domains, specializations, projects };

    return {
      ...references,
      capabilities: capabilityItems.map((item) => this.mapCapability(item, references)),
    };
  }

  public async getProjectPage(keyword: string, nextLink?: string): Promise<IEmployeeCapabilityProjectPage> {
    const page = nextLink
      ? await this.getItemsByUrl<any>(nextLink)
      : await this.getItems<any>(LISTS.projects, {
        select: PROJECT_SELECT,
        filter: this.projectSearchFilter(keyword),
        orderBy: [{ field: "ProjectCode" }, { field: "Title" }],
        top: PROJECT_PAGE_SIZE,
      });

    return {
      items: page.items.map((item) => this.mapProject(item)),
      nextLink: page.nextLink,
    };
  }

  public async getProjectById(projectId: number): Promise<IEmployeeCapabilityProjectReference | undefined> {
    const item = await this.getItemById<any>(LISTS.projects, projectId, { select: PROJECT_SELECT });
    return item ? this.mapProject(item) : undefined;
  }

  public async getByCapabilityKey(capabilityKey: string): Promise<IEmployeeCapability | undefined> {
    const snapshot = await this.getSnapshot();
    return snapshot.capabilities.find((item) => item.capabilityKey === capabilityKey);
  }

  public async create(draft: IEmployeeCapabilityDraft, capabilityKey: string): Promise<IEmployeeCapability> {
    const records = await this.createMany([{ draft, capabilityKey }]);
    const record = records[0];
    if (!record) throw new Error("Không thể tạo năng lực.");
    return record;
  }

  public async createMany(items: readonly IEmployeeCapabilityCreateInput[]): Promise<readonly IEmployeeCapability[]> {
    if (items.length === 0) return [];

    let snapshot = await this.getSnapshot();
    const projectId = items[0].draft.projectId;
    if (items.some((item) => item.draft.projectId !== projectId)) {
      throw new Error("Các năng lực trong cùng một lần tạo phải dùng chung Dự án.");
    }
    if (projectId !== undefined && !snapshot.projects.some((project) => project.id === projectId)) {
      const project = await this.getProjectById(projectId);
      if (project) snapshot = { ...snapshot, projects: [...snapshot.projects, project] };
    }

    const prepared = items.map(({ draft, capabilityKey }) => {
      const employee = snapshot.employees.find((item) => item.id === draft.employeeId);
      const specialization = snapshot.specializations.find((item) => item.id === draft.specializationId);
      const domain = specialization && snapshot.domains.find((item) => item.id === specialization.domainId);
      const project = draft.projectId === undefined
        ? undefined
        : snapshot.projects.find((item) => item.id === draft.projectId);
      if (!employee || !specialization || !domain || (draft.projectId !== undefined && !project)) {
        throw new Error("Không thể xác định dữ liệu tham chiếu trước khi lưu năng lực.");
      }
      return { draft, capabilityKey, employee, specialization, domain, project };
    });

    const existingKeys = new Set(snapshot.capabilities.map((item) => item.capabilityKey));
    const batchKeys = new Set<string>();
    if (prepared.some(({ capabilityKey }) => {
      if (existingKeys.has(capabilityKey) || batchKeys.has(capabilityKey)) return true;
      batchKeys.add(capabilityKey);
      return false;
    })) {
      throw new Error("Capability đã tồn tại.");
    }

    const createdRecords: IEmployeeCapability[] = [];
    const createdIds: number[] = [];
    try {
      for (const item of prepared) {
        const created = await this.addItem<any>(
          LISTS.capabilities,
          this.createPayload(item.draft, item.capabilityKey, item.employee, item.specialization),
        );
        const id = this.requiredId(created, "Năng lực");
        createdIds.push(id);
        createdRecords.push({
          id,
          capabilityKey: item.capabilityKey,
          employeeId: item.draft.employeeId,
          employeeTitle: item.employee.title,
          specializationId: item.draft.specializationId,
          specializationTitle: item.specialization.title,
          specializationCode: item.specialization.code,
          domainId: item.domain.id,
          domainTitle: item.domain.title,
          projectId: item.draft.projectId,
          projectTitle: item.project?.title,
          projectCode: item.project?.code,
          region: item.draft.region,
          maxSupportLevel: item.draft.maxSupportLevel,
          capabilityRole: item.draft.capabilityRole,
          effectiveFrom: item.draft.effectiveFrom,
          effectiveTo: item.draft.effectiveTo,
          isActive: item.draft.isActive,
        });
      }
      return createdRecords;
    } catch (error) {
      let cleanupFailed = false;
      await Promise.all(createdIds.map(async (id) => {
        try {
          await this.deleteItem(LISTS.capabilities, id);
        } catch (_cleanupError) {
          cleanupFailed = true;
        }
      }));
      if (cleanupFailed) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Đã tạo một phần năng lực nhưng không thể hoàn tác. ${message}`);
      }
      throw error;
    }
  }

  public async update(id: number, updates: IEmployeeCapabilityMutableFields): Promise<IEmployeeCapability> {
    const snapshot = await this.getSnapshot();
    const existing = snapshot.capabilities.find((item) => item.id === id);
    if (!existing) throw new Error("Không tìm thấy năng lực cần cập nhật.");

    await this.updateItem(LISTS.capabilities, id, {
      MaxSupportLevel: updates.maxSupportLevel,
      EffectiveFrom: updates.effectiveFrom,
      EffectiveTo: updates.effectiveTo || null,
      IsActive: updates.isActive,
    });
    return { ...existing, ...updates };
  }

  private async getReferencedProjectItems(capabilityItems: readonly any[]): Promise<readonly any[]> {
    const projectIds = Array.from(new Set(capabilityItems
      .map((item) => this.optionalLookupId(item.ProjectId, item.ProjectIdId))
      .filter((id): id is number => id !== undefined)));
    if (projectIds.length === 0) return [];

    const batches: number[][] = [];
    for (let index = 0; index < projectIds.length; index += PROJECT_REFERENCE_BATCH_SIZE) {
      batches.push(projectIds.slice(index, index + PROJECT_REFERENCE_BATCH_SIZE));
    }
    const projectBatches = await Promise.all(batches.map((ids) => this.getAllItems<any>(LISTS.projects, {
      select: PROJECT_SELECT,
      filter: `(${ids.map((id) => `Id eq ${id}`).join(" or ")})`,
      orderBy: [{ field: "ProjectCode" }, { field: "Title" }],
    })));
    return projectBatches.reduce<any[]>((all, batch) => all.concat(batch), []);
  }

  private projectSearchFilter(keyword: string): string | undefined {
    const value = keyword.trim();
    if (!value) return undefined;
    const escaped = value.replace(/'/g, "''");
    return `(substringof('${escaped}', ProjectCode) or substringof('${escaped}', ProjectName) or substringof('${escaped}', Title))`;
  }

  private createPayload(
    draft: IEmployeeCapabilityDraft,
    capabilityKey: string,
    employee: IEmployeeCapabilityEmployeeReference,
    specialization: IEmployeeCapabilitySpecializationReference,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      Title: `${employee.title} — ${specialization.title}`,
      CapabilityKey: capabilityKey,
      EmployeeIdId: Number(draft.employeeId),
      SpecializationIdId: Number(draft.specializationId),
      Region: draft.region,
      MaxSupportLevel: draft.maxSupportLevel,
      CapabilityRole: draft.capabilityRole,
      IsActive: draft.isActive,
      EffectiveFrom: draft.effectiveFrom,
      EffectiveTo: draft.effectiveTo || null,
    };
    if (draft.projectId !== undefined) payload.ProjectIdId = Number(draft.projectId);
    return payload;
  }

  private mapEmployee(item: any): IEmployeeCapabilityEmployeeReference {
    return {
      id: this.requiredId(item, "Nhân sự"),
      // Title from TSS_Employees preserves the Vietnamese HRM display name.
      title: this.requiredText(item.Title || item.FullName || item.Email, "Tên Nhân sự"),
      employeeCode: this.optionalText(item.EmployeeKey),
      isActive: this.normalizeActivity(item.IsTssActive),
    };
  }

  private mapSpecialization(item: any): IEmployeeCapabilitySpecializationReference {
    return {
      id: this.requiredId(item, "Chuyên môn"),
      code: this.requiredText(item.SpecializationCode, "Mã Chuyên môn"),
      title: this.requiredText(item.Title, "Tên Chuyên môn"),
      domainId: this.requiredLookupId(item.DomainId, item.DomainIdId, "Lĩnh vực"),
      isActive: this.normalizeActivity(item.IsActive),
    };
  }

  private mapProject(item: any): IEmployeeCapabilityProjectReference {
    const title = this.optionalText(item.ProjectName) || this.optionalText(item.Title) || this.optionalText(item.ProjectCode);
    return {
      id: this.requiredId(item, "Dự án"),
      code: this.requiredText(item.ProjectCode || item.Title, "Mã Dự án"),
      title: title || "Dự án chưa đặt tên",
      isActive: this.normalizeActivity(item.IsActive, true),
    };
  }

  private mapCapability(
    item: any,
    references: Pick<IEmployeeCapabilitySnapshot, "employees" | "domains" | "specializations" | "projects">,
  ): IEmployeeCapability {
    const employeeId = this.requiredLookupId(item.EmployeeId, item.EmployeeIdId, "Nhân sự");
    const specializationId = this.requiredLookupId(item.SpecializationId, item.SpecializationIdId, "Chuyên môn");
    const projectId = this.optionalLookupId(item.ProjectId, item.ProjectIdId);
    const employee = references.employees.find((record) => record.id === employeeId);
    const specialization = references.specializations.find((record) => record.id === specializationId);
    const domain = specialization && references.domains.find((record) => record.id === specialization.domainId);
    const project = projectId === undefined ? undefined : references.projects.find((record) => record.id === projectId);
    if (!specialization || !domain) throw new Error("Capability có Chuyên môn hoặc Lĩnh vực tham chiếu không hợp lệ.");

    return {
      id: this.requiredId(item, "Năng lực"),
      capabilityKey: this.requiredText(item.CapabilityKey, "CapabilityKey"),
      employeeId,
      employeeTitle: employee?.title || this.requiredText(item.EmployeeId?.Title, "Tên Nhân sự"),
      specializationId,
      specializationTitle: specialization.title || this.requiredText(item.SpecializationId?.Title, "Tên Chuyên môn"),
      specializationCode: specialization.code,
      domainId: domain.id,
      domainTitle: domain.title,
      projectId,
      projectTitle: project?.title || this.optionalText(item.ProjectId?.Title),
      projectCode: project?.code,
      region: item.Region as EmployeeCapabilityRegion,
      maxSupportLevel: item.MaxSupportLevel as EmployeeCapabilityLevel,
      capabilityRole: item.CapabilityRole as EmployeeCapabilityRole,
      effectiveFrom: this.requiredText(item.EffectiveFrom, "Ngày bắt đầu hiệu lực"),
      effectiveTo: this.optionalText(item.EffectiveTo),
      isActive: this.normalizeActivity(item.IsActive),
    };
  }

  private requiredId(item: any, label: string): number {
    const id = Number(item?.Id ?? item?.ID);
    if (!Number.isFinite(id) || id <= 0) throw new Error(`${label} không có ID SharePoint hợp lệ.`);
    return id;
  }

  private requiredLookupId(lookup: any, fallback: unknown, label: string): number {
    const id = Number(lookup?.Id ?? lookup?.ID ?? fallback);
    if (!Number.isFinite(id) || id <= 0) throw new Error(`${label} tham chiếu không hợp lệ.`);
    return id;
  }

  private optionalLookupId(lookup: any, fallback: unknown): number | undefined {
    const value = lookup?.Id ?? lookup?.ID ?? fallback;
    if (value === undefined || value === null || value === "") return undefined;
    const id = Number(value);
    if (!Number.isFinite(id) || id <= 0) throw new Error("Dự án tham chiếu không hợp lệ.");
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

  private normalizeActivity(value: unknown, defaultValue = false): boolean {
    if (value === undefined || value === null || value === "") return defaultValue;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    return String(value).toLocaleLowerCase() === "true" || String(value) === "1";
  }
}
