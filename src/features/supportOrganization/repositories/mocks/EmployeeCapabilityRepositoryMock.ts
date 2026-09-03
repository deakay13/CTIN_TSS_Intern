import type {
  IEmployeeCapability,
  IEmployeeCapabilityCreateInput,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilityMutableFields,
  IEmployeeCapabilityProjectPage,
  IEmployeeCapabilityProjectReference,
  IEmployeeCapabilitySnapshot,
} from "../../domain/models/EmployeeCapability";
import type { IEmployeeCapabilityRepository } from "../IEmployeeCapabilityRepository";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class EmployeeCapabilityRepositoryMock implements IEmployeeCapabilityRepository {
  private readonly employees: IEmployeeCapabilitySnapshot["employees"] = [
    { id: 101, title: "Nguyễn Văn An", employeeCode: "NV-101", isActive: true },
    { id: 102, title: "Trần Thị Bình", employeeCode: "NV-102", isActive: true },
    { id: 103, title: "Lê Văn Cường", employeeCode: "NV-103", isActive: false },
  ];

  private readonly domains: IEmployeeCapabilitySnapshot["domains"] = [
    { id: 201, title: "Hạ tầng", isActive: true },
    { id: 202, title: "Ứng dụng", isActive: true },
    { id: 203, title: "Lĩnh vực cũ", isActive: false },
  ];

  private readonly specializations: IEmployeeCapabilitySnapshot["specializations"] = [
    { id: 301, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 201, isActive: true },
    { id: 302, code: "ERP", title: "ERP", domainId: 202, isActive: true },
    { id: 303, code: "LEGACY", title: "Chuyên môn ngừng", domainId: 203, isActive: false },
  ];

  private readonly projects: IEmployeeCapabilitySnapshot["projects"] = [
    { id: 401, code: "PRJ-CRM", title: "CRM", isActive: true },
    { id: 402, code: "PRJ-ARCHIVE", title: "Dự án lưu trữ", isActive: false },
  ];

  private capabilities: IEmployeeCapability[] = [{
    id: 501,
    capabilityKey: "EMP:101|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:PRJ-CRM",
    employeeId: 101,
    employeeTitle: "Nguyễn Văn An",
    specializationId: 301,
    specializationTitle: "Định tuyến mạng",
    specializationCode: "NETWORK-ROUTING",
    domainId: 201,
    domainTitle: "Hạ tầng",
    projectId: 401,
    projectTitle: "CRM",
    projectCode: "PRJ-CRM",
    region: "Miền Bắc",
    maxSupportLevel: "L2",
    capabilityRole: "Engineer",
    effectiveFrom: "2026-08-01T00:00:00.000Z",
    isActive: true,
  }];

  public async getSnapshot(): Promise<IEmployeeCapabilitySnapshot> {
    const referencedProjectIds = new Set(this.capabilities
      .map((capability) => capability.projectId)
      .filter((projectId): projectId is number => projectId !== undefined));
    return clone({
      capabilities: this.capabilities,
      employees: this.employees,
      domains: this.domains,
      specializations: this.specializations,
      projects: this.projects.filter((project) => referencedProjectIds.has(project.id)),
    });
  }

  public async getProjectPage(keyword: string, nextLink?: string): Promise<IEmployeeCapabilityProjectPage> {
    const search = keyword.trim().toLocaleLowerCase();
    const matching = this.projects.filter((project) => !search || `${project.code} ${project.title}`.toLocaleLowerCase().includes(search));
    const offset = Number(nextLink);
    const start = Number.isInteger(offset) && offset > 0 ? offset : 0;
    const items = matching.slice(start, start + 50);
    const nextOffset = start + items.length;
    return clone({ items, nextLink: nextOffset < matching.length ? String(nextOffset) : undefined });
  }

  public async getProjectById(projectId: number): Promise<IEmployeeCapabilityProjectReference | undefined> {
    return clone(this.projects.find((project) => project.id === projectId));
  }

  public async getByCapabilityKey(capabilityKey: string): Promise<IEmployeeCapability | undefined> {
    return clone(this.capabilities.find((item) => item.capabilityKey === capabilityKey));
  }

  public async create(draft: IEmployeeCapabilityDraft, capabilityKey: string): Promise<IEmployeeCapability> {
    const records = await this.createMany([{ draft, capabilityKey }]);
    const record = records[0];
    if (!record) throw new Error("Không thể tạo năng lực.");
    return record;
  }

  public async createMany(items: readonly IEmployeeCapabilityCreateInput[]): Promise<readonly IEmployeeCapability[]> {
    if (items.length === 0) return [];

    const existingKeys = new Set(this.capabilities.map((item) => item.capabilityKey));
    const batchKeys = new Set<string>();
    if (items.some(({ capabilityKey }) => {
      if (existingKeys.has(capabilityKey) || batchKeys.has(capabilityKey)) return true;
      batchKeys.add(capabilityKey);
      return false;
    })) {
      throw new Error("Capability đã tồn tại.");
    }

    const prepared = items.map(({ draft, capabilityKey }) => {
      const employee = this.employees.find((item) => item.id === draft.employeeId);
      const specialization = this.specializations.find((item) => item.id === draft.specializationId);
      const domain = specialization && this.domains.find((item) => item.id === specialization.domainId);
      const project = draft.projectId === undefined ? undefined : this.projects.find((item) => item.id === draft.projectId);
      if (!employee || !specialization || !domain || (draft.projectId !== undefined && !project)) {
        throw new Error("Không thể xác định dữ liệu tham chiếu trước khi lưu năng lực.");
      }
      return { draft, capabilityKey, employee, specialization, domain, project };
    });

    const firstId = this.nextId();
    const records = prepared.map((item, index): IEmployeeCapability => ({
      id: firstId + index,
      capabilityKey: item.capabilityKey,
      employeeId: item.employee.id,
      employeeTitle: item.employee.title,
      specializationId: item.specialization.id,
      specializationTitle: item.specialization.title,
      specializationCode: item.specialization.code,
      domainId: item.domain.id,
      domainTitle: item.domain.title,
      projectId: item.project?.id,
      projectTitle: item.project?.title,
      projectCode: item.project?.code,
      ...item.draft,
    }));
    this.capabilities.push(...records);
    return clone(records);
  }

  public async update(id: number, updates: IEmployeeCapabilityMutableFields): Promise<IEmployeeCapability> {
    const index = this.capabilities.findIndex((item) => item.id === id);
    if (index < 0) throw new Error("Không tìm thấy năng lực cần cập nhật.");
    this.capabilities[index] = { ...this.capabilities[index], ...updates };
    return clone(this.capabilities[index]);
  }

  private nextId(): number {
    return this.capabilities.reduce((maximum, item) => Math.max(maximum, item.id), 0) + 1;
  }
}
