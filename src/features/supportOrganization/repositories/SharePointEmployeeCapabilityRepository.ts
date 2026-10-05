import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";

import type {
  EmployeeCapabilityLevel,
  EmployeeCapabilityRegion,
  EmployeeCapabilityRole,
  IEmployeeCapability,
  IEmployeeCapabilityCreateInput,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityEmployeeReference,
  IEmployeeCapabilityMutableFields,
  IEmployeeCapabilityProjectReference,
  IEmployeeCapabilitySnapshot,
  IEmployeeCapabilitySpecializationReference,
  IEmployeeCapabilityDomainReference,
  IEmployeeCapabilityTechnologyReference,
} from "../domain/models/EmployeeCapability";
import type { IEmployeeCapabilityRepository } from "./IEmployeeCapabilityRepository";

interface ICapabilityLookupField {
  readonly InternalName: string;
  readonly TypeAsString: string;
  readonly Required: boolean;
}

interface ICapabilityStorageSchema {
  readonly hasDomain: boolean;
  readonly hasTechnology: boolean;
  readonly specializationRequired: boolean;
}

const LISTS = {
  capabilities: "TSS_EmployeeCapabilities",
  employees: "TSS_Employees",
  domains: "TSS_Domains",
  specializations: "TSS_Specializations",
  technologies: "TSS_Technologies",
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
const PROJECT_REFERENCE_BATCH_SIZE = 50;

export class SharePointEmployeeCapabilityRepository extends ListRepository implements IEmployeeCapabilityRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getSnapshot(): Promise<IEmployeeCapabilitySnapshot> {
    const schema = await this.getStorageSchema();
    const optionalLookups = [
      ...(schema.hasDomain ? ["DomainId"] : []),
      ...(schema.hasTechnology ? ["TechnologyId"] : []),
    ];
    const [capabilityItems, employeeItems, domainItems, specializationItems, technologyItems] = await Promise.all([
      this.getAllItems<any>(LISTS.capabilities, {
        select: [...CAPABILITY_SELECT, ...optionalLookups.reduce<string[]>((fields, name) => fields.concat(`${name}/Id`, `${name}/Title`), [])],
        expand: ["EmployeeId", "SpecializationId", "ProjectId", ...optionalLookups],
        top: 200,
        orderBy: [{ field: "Id", ascending: false }],
      }),
      this.getAllItems<any>(LISTS.employees, { select: EMPLOYEE_SELECT, orderBy: [{ field: "Title" }] }),
      this.getAllItems<any>(LISTS.domains, { select: DOMAIN_SELECT, orderBy: [{ field: "Title" }] }),
      this.getAllItems<any>(LISTS.specializations, {
        select: SPECIALIZATION_SELECT,
        expand: ["DomainId"],
        orderBy: [{ field: "Title" }],
      }),
      this.getAllItems<any>(LISTS.technologies, {
        select: ["Id", "Title", "TechnologyCode", "SpecializationId/Id", "IsActive"],
        expand: ["SpecializationId"], top: 200, orderBy: [{ field: "Title" }],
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
    const technologies: IEmployeeCapabilityTechnologyReference[] = technologyItems.map((item) => ({
      id: this.requiredId(item, "Công nghệ"), code: this.requiredText(item.TechnologyCode, "Mã Công nghệ"),
      title: this.requiredText(item.Title, "Tên Công nghệ"),
      specializationId: this.requiredLookupId(item.SpecializationId, item.SpecializationIdId, "Chuyên môn"),
      isActive: this.normalizeActivity(item.IsActive),
    }));
    const references = { employees, domains, specializations, technologies, projects };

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
    const records = await this.createMany([{ draft, capabilityKey }]);
    const record = records[0];
    if (!record) throw new Error("Không thể tạo năng lực.");
    return record;
  }

  public async createMany(items: readonly IEmployeeCapabilityCreateInput[]): Promise<readonly IEmployeeCapability[]> {
    if (items.length === 0) return [];

    const schema = await this.getStorageSchema();
    // Check the whole batch before writing; do not discard details that cannot be stored.
    for (const { draft } of items) {
      if (draft.specializationId === undefined && !schema.hasDomain) {
        throw new Error("Chưa thể lưu năng lực chỉ có Lĩnh vực. Cần cập nhật cấu hình Ma trận năng lực để hỗ trợ Lĩnh vực độc lập.");
      }
      if (draft.specializationId === undefined && schema.specializationRequired) {
        throw new Error("Cấu hình Ma trận năng lực hiện vẫn bắt buộc Chuyên môn. Cần cập nhật cấu hình trước khi lưu chỉ Lĩnh vực.");
      }
      if (draft.technologyId !== undefined && !schema.hasTechnology) {
        throw new Error("Chưa thể lưu Công nghệ. Cần cập nhật cấu hình Ma trận năng lực để hỗ trợ Công nghệ.");
      }
    }
    const snapshot = await this.getSnapshot();

    const prepared = items.map(({ draft, capabilityKey }) => {
      const employee = snapshot.employees.find((item) => item.id === draft.employeeId);
      const specialization = snapshot.specializations.find((item) => item.id === draft.specializationId);
      const domain = snapshot.domains.find((item) => item.id === (draft.domainId ?? specialization?.domainId));
      const technology = snapshot.technologies?.find((item) => item.id === draft.technologyId);
      if (!employee || !domain || (draft.specializationId !== undefined && !specialization)
        || (specialization && specialization.domainId !== domain.id)
        || (draft.technologyId !== undefined && (!technology || !specialization || technology.specializationId !== specialization.id))) {
        throw new Error("Không thể xác định dữ liệu tham chiếu trước khi lưu năng lực.");
      }
      return { draft, capabilityKey, employee, specialization, domain, technology };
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
          this.createPayload(item.draft, item.capabilityKey, item.employee, item.domain, schema, item.specialization, item.technology),
        );
        const id = this.requiredId(created, "Năng lực");
        createdIds.push(id);
        createdRecords.push({
          id,
          capabilityKey: item.capabilityKey,
          employeeId: item.draft.employeeId,
          employeeTitle: item.employee.title,
          specializationId: item.draft.specializationId,
          specializationTitle: item.specialization?.title || "",
          specializationCode: item.specialization?.code || "",
          technologyId: item.technology?.id,
          technologyTitle: item.technology?.title,
          technologyCode: item.technology?.code,
          domainId: item.domain.id,
          domainTitle: item.domain.title,
          region: item.draft.region,
          maxSupportLevel: item.draft.maxSupportLevel,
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

  private getStorageSchema(): Promise<ICapabilityStorageSchema> {
    const cacheKey = "employee-capability-storage-schema";
    const cached = this.cache.get(cacheKey) as Promise<ICapabilityStorageSchema> | undefined;
    if (cached) return cached;

    const request = (async (): Promise<ICapabilityStorageSchema> => {
      const filter = ["DomainId", "TechnologyId", "SpecializationId"].map((name) => `InternalName eq '${name}'`).join(" or ");
      let page = await this.getItemsByUrl<ICapabilityLookupField>(
        `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${LISTS.capabilities}')/fields?$select=InternalName,TypeAsString,Required&$filter=${encodeURIComponent(filter)}&$top=10`,
      );
      const fields = [...page.items];
      while (page.nextLink) {
        page = await this.getItemsByUrl<ICapabilityLookupField>(page.nextLink);
        fields.push(...page.items);
      }
      const specialization = fields.find((field) => field.InternalName === "SpecializationId");
      if (!specialization || fields.some((field) => field.TypeAsString !== "Lookup")) {
        throw new Error("Cấu hình tham chiếu Ma trận năng lực không hợp lệ. Vui lòng kiểm tra cấu hình Lĩnh vực, Chuyên môn và Công nghệ.");
      }
      return {
        hasDomain: fields.some((field) => field.InternalName === "DomainId"),
        hasTechnology: fields.some((field) => field.InternalName === "TechnologyId"),
        specializationRequired: specialization.Required,
      };
    })();
    this.cache.set(cacheKey, request);
    // Retry must re-read metadata after transient or permission errors.
    void request.catch(() => {
      if (this.cache.get(cacheKey) === request) this.cache.delete(cacheKey);
    });
    return request;
  }

  private createPayload(
    draft: IEmployeeCapabilityDraft,
    capabilityKey: string,
    employee: IEmployeeCapabilityEmployeeReference,
    domain: IEmployeeCapabilityDomainReference,
    schema: ICapabilityStorageSchema,
    specialization?: IEmployeeCapabilitySpecializationReference,
    technology?: IEmployeeCapabilityTechnologyReference,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      Title: `${employee.title} — ${technology?.title || specialization?.title || domain.title}`,
      CapabilityKey: capabilityKey,
      EmployeeIdId: Number(draft.employeeId),
      ...(schema.hasDomain ? { DomainIdId: domain.id } : {}),
      SpecializationIdId: specialization?.id ?? null,
      ...(schema.hasTechnology ? { TechnologyIdId: technology?.id ?? null } : {}),
      Region: draft.region,
      MaxSupportLevel: draft.maxSupportLevel,
      IsActive: draft.isActive,
      EffectiveFrom: draft.effectiveFrom,
      EffectiveTo: draft.effectiveTo || null,
    };
    return payload;
  }

  private mapEmployee(item: any): IEmployeeCapabilityEmployeeReference {
    return {
      id: this.requiredId(item, "Nhân sự"),
      // Title from TSS_Employees preserves the Vietnamese HRM display name.
      title: this.requiredText(getEmployeeDisplayName(item, this.optionalText(item.Email)), "Tên Nhân sự"),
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
    references: Pick<IEmployeeCapabilitySnapshot, "employees" | "domains" | "specializations" | "technologies" | "projects">,
  ): IEmployeeCapability {
    const employeeId = this.requiredLookupId(item.EmployeeId, item.EmployeeIdId, "Nhân sự");
    const specializationId = this.optionalLookupId(item.SpecializationId, item.SpecializationIdId);
    const technologyId = this.optionalLookupId(item.TechnologyId, item.TechnologyIdId);
    const projectId = this.optionalLookupId(item.ProjectId, item.ProjectIdId);
    const employee = references.employees.find((record) => record.id === employeeId);
    const specialization = references.specializations.find((record) => record.id === specializationId);
    const domainId = this.optionalLookupId(item.DomainId, item.DomainIdId) ?? specialization?.domainId;
    const domain = references.domains.find((record) => record.id === domainId);
    const technology = references.technologies?.find((record) => record.id === technologyId);
    const project = projectId === undefined ? undefined : references.projects.find((record) => record.id === projectId);
    if (!domain || (specializationId !== undefined && !specialization)
      || (specialization && specialization.domainId !== domain.id)
      || (technologyId !== undefined && (!technology || !specialization || technology.specializationId !== specialization.id))) {
      throw new Error("Năng lực có Lĩnh vực, Chuyên môn hoặc Công nghệ tham chiếu không hợp lệ.");
    }

    return {
      id: this.requiredId(item, "Năng lực"),
      capabilityKey: this.requiredText(item.CapabilityKey, "CapabilityKey"),
      employeeId,
      employeeTitle: employee?.title || this.requiredText(getEmployeeDisplayName(item.EmployeeId), "Tên Nhân sự"),
      specializationId,
      specializationTitle: specialization?.title || "",
      specializationCode: specialization?.code || "",
      technologyId,
      technologyTitle: technology?.title,
      technologyCode: technology?.code,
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
    if (!Number.isInteger(id) || id <= 0) throw new Error("Dữ liệu tham chiếu không hợp lệ.");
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
