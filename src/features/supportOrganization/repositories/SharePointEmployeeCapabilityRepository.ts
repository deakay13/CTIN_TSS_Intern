import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type {
  EmployeeCapabilityLevel,
  EmployeeCapabilityRegion,
  EmployeeCapabilityRole,
  IEmployeeCapability,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityEmployeeReference,
  IEmployeeCapabilityMutableFields,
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

export class SharePointEmployeeCapabilityRepository extends ListRepository implements IEmployeeCapabilityRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getSnapshot(): Promise<IEmployeeCapabilitySnapshot> {
    const [capabilityItems, employeeItems, domainItems, specializationItems, projectItems] = await Promise.all([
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
      this.getAllItems<any>(LISTS.projects, { select: PROJECT_SELECT, orderBy: [{ field: "ProjectCode" }, { field: "Title" }] }),
    ]);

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

  public async getByCapabilityKey(capabilityKey: string): Promise<IEmployeeCapability | undefined> {
    const snapshot = await this.getSnapshot();
    return snapshot.capabilities.find((item) => item.capabilityKey === capabilityKey);
  }

  public async create(draft: IEmployeeCapabilityDraft, capabilityKey: string): Promise<IEmployeeCapability> {
    const snapshot = await this.getSnapshot();
    const employee = snapshot.employees.find((item) => item.id === draft.employeeId);
    const specialization = snapshot.specializations.find((item) => item.id === draft.specializationId);
    const domain = specialization && snapshot.domains.find((item) => item.id === specialization.domainId);
    const project = draft.projectId === undefined ? undefined : snapshot.projects.find((item) => item.id === draft.projectId);
    if (!employee || !specialization || !domain || (draft.projectId !== undefined && !project)) {
      throw new Error("Không thể xác định dữ liệu tham chiếu trước khi lưu năng lực.");
    }

    const created = await this.addItem<any>(LISTS.capabilities, this.createPayload(draft, capabilityKey, employee, specialization));
    return {
      id: this.requiredId(created, "Năng lực"),
      capabilityKey,
      employeeId: draft.employeeId,
      employeeTitle: employee.title,
      specializationId: draft.specializationId,
      specializationTitle: specialization.title,
      specializationCode: specialization.code,
      domainId: domain.id,
      domainTitle: domain.title,
      projectId: draft.projectId,
      projectTitle: project?.title,
      projectCode: project?.code,
      region: draft.region,
      maxSupportLevel: draft.maxSupportLevel,
      capabilityRole: draft.capabilityRole,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: draft.effectiveTo,
      isActive: draft.isActive,
    };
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
