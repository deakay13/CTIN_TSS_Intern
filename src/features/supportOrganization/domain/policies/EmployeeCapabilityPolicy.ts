import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  EmployeeCapabilityLevel,
  EmployeeCapabilityRegion,
  EmployeeCapabilityRole,
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "../models/EmployeeCapability";

export interface IEmployeeCapabilityKeyInput {
  readonly employeeId: number;
  readonly specializationCode: string;
  readonly region: EmployeeCapabilityRegion;
  readonly capabilityRole: EmployeeCapabilityRole;
  readonly projectCode?: string;
}

export interface IEmployeeCapabilityReferenceLineage {
  readonly employee: IEmployeeCapabilitySnapshot["employees"][number];
  readonly domain: IEmployeeCapabilitySnapshot["domains"][number];
  readonly specialization: IEmployeeCapabilitySnapshot["specializations"][number];
  readonly project?: IEmployeeCapabilitySnapshot["projects"][number];
}

const LEVEL_RANK: Record<EmployeeCapabilityLevel, number> = { L1: 1, L2: 2, L3: 3 };

const includes = <T extends string>(values: readonly T[], value: string): value is T => values.indexOf(value as T) >= 0;

const normalizeCode = (value: string | undefined): string => String(value || "").trim().toLocaleUpperCase();

export class EmployeeCapabilityPolicy {
  public static buildCapabilityKey(input: IEmployeeCapabilityKeyInput): string {
    if (!Number.isInteger(input.employeeId) || input.employeeId <= 0) {
      throw new Error("Nhân sự được chọn không hợp lệ.");
    }
    const specializationCode = normalizeCode(input.specializationCode);
    if (!specializationCode) throw new Error("Chuyên môn được chọn không hợp lệ.");

    this.validateChoiceValues({
      employeeId: input.employeeId,
      specializationId: 1,
      region: input.region,
      maxSupportLevel: "L1",
      capabilityRole: input.capabilityRole,
      effectiveFrom: "2000-01-01",
      isActive: true,
    });

    return `EMP:${input.employeeId}|SP:${specializationCode}|RG:${input.region}|ROLE:${input.capabilityRole}|PRJ:${normalizeCode(input.projectCode) || "ALL"}`;
  }

  public static getSupportLevelRank(level: EmployeeCapabilityLevel): number {
    return LEVEL_RANK[level];
  }

  public static validateChoiceValues(draft: IEmployeeCapabilityDraft): void {
    if (!includes(EMPLOYEE_CAPABILITY_REGIONS, draft.region)) throw new Error("Khu vực không hợp lệ.");
    if (!includes(EMPLOYEE_CAPABILITY_LEVELS, draft.maxSupportLevel)) throw new Error("Cấp hỗ trợ không hợp lệ.");
    if (!includes(EMPLOYEE_CAPABILITY_ROLES, draft.capabilityRole)) throw new Error("Vai trò năng lực không hợp lệ.");
  }

  public static validateBatchChoiceValues(batch: IEmployeeCapabilityBatchDraft): void {
    if (!batch.rows.length) throw new Error("Vui lòng thêm ít nhất một Chuyên môn.");

    const specializationIds = new Set<number>();
    batch.rows.forEach((row) => {
      if (!Number.isInteger(row.domainId) || row.domainId <= 0) {
        throw new Error("Lĩnh vực của Chuyên môn được chọn không hợp lệ.");
      }
      if (!Number.isInteger(row.specializationId) || row.specializationId <= 0) {
        throw new Error("Chuyên môn được chọn không hợp lệ.");
      }
      if (specializationIds.has(row.specializationId)) {
        throw new Error("Không thể chọn trùng Chuyên môn trong cùng một lần tạo.");
      }
      specializationIds.add(row.specializationId);
      this.validateChoiceValues({
        employeeId: batch.employeeId,
        specializationId: row.specializationId,
        region: batch.region,
        maxSupportLevel: row.maxSupportLevel,
        capabilityRole: row.capabilityRole,
        projectId: batch.projectId,
        effectiveFrom: batch.effectiveFrom,
        effectiveTo: batch.effectiveTo,
        isActive: batch.isActive,
      });
    });
  }

  public static validateEffectivePeriod(effectiveFrom: string, effectiveTo?: string): void {
    if (!effectiveFrom || Number.isNaN(new Date(effectiveFrom).getTime())) {
      throw new Error("Ngày bắt đầu hiệu lực không hợp lệ.");
    }
    if (!effectiveTo) return;
    const end = new Date(effectiveTo).getTime();
    if (Number.isNaN(end)) throw new Error("Ngày kết thúc hiệu lực không hợp lệ.");
    if (end < new Date(effectiveFrom).getTime()) {
      throw new Error("Ngày kết thúc không được trước ngày bắt đầu.");
    }
  }

  public static validateReferenceLineage(
    snapshot: IEmployeeCapabilitySnapshot,
    draft: IEmployeeCapabilityDraft,
  ): IEmployeeCapabilityReferenceLineage {
    const employee = snapshot.employees.find((item) => item.id === Number(draft.employeeId));
    if (!employee) throw new Error("Nhân sự được chọn không tồn tại.");
    if (!employee.isActive) throw new Error("Nhân sự được chọn không còn hoạt động.");

    const specialization = snapshot.specializations.find((item) => item.id === Number(draft.specializationId));
    if (!specialization) throw new Error("Chuyên môn được chọn không tồn tại.");
    if (!specialization.isActive) throw new Error("Chuyên môn được chọn không còn hoạt động.");

    const domain = snapshot.domains.find((item) => item.id === specialization.domainId);
    if (!domain) throw new Error("Lĩnh vực của Chuyên môn được chọn không tồn tại.");
    if (!domain.isActive) throw new Error("Lĩnh vực của Chuyên môn được chọn không còn hoạt động.");

    if (draft.projectId === undefined || draft.projectId === null) {
      return { employee, domain, specialization };
    }
    const project = snapshot.projects.find((item) => item.id === Number(draft.projectId));
    if (!project) throw new Error("Dự án được chọn không tồn tại.");
    if (!project.isActive) throw new Error("Dự án được chọn không còn hoạt động.");
    return { employee, domain, specialization, project };
  }

  public static validateBatchReferenceLineage(
    snapshot: IEmployeeCapabilitySnapshot,
    batch: IEmployeeCapabilityBatchDraft,
  ): readonly IEmployeeCapabilityReferenceLineage[] {
    return batch.rows.map((row) => {
      const lineage = this.validateReferenceLineage(snapshot, {
        employeeId: batch.employeeId,
        specializationId: row.specializationId,
        region: batch.region,
        maxSupportLevel: row.maxSupportLevel,
        capabilityRole: row.capabilityRole,
        projectId: batch.projectId,
        effectiveFrom: batch.effectiveFrom,
        effectiveTo: batch.effectiveTo,
        isActive: batch.isActive,
      });
      if (lineage.domain.id !== row.domainId) {
        throw new Error(`Chuyên môn ${lineage.specialization.title} không thuộc Lĩnh vực đã chọn.`);
      }
      return lineage;
    });
  }

  public static validateUpdateIdentity(existing: IEmployeeCapability, next: IEmployeeCapabilityDraft): void {
    const isSameIdentity = existing.employeeId === next.employeeId
      && existing.specializationId === next.specializationId
      && existing.region === next.region
      && existing.capabilityRole === next.capabilityRole
      && (existing.projectId || undefined) === (next.projectId || undefined);
    if (!isSameIdentity) {
      throw new Error("Không thể thay đổi Nhân sự, Chuyên môn, Khu vực, Vai trò hoặc Dự án của bản ghi đã tạo.");
    }
  }
}
