import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EmployeeCapabilityLevel,
  EmployeeCapabilityRegion,
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "../models/EmployeeCapability";

export interface IEmployeeCapabilityKeyInput {
  readonly employeeId: number;
  readonly domainId?: number;
  readonly specializationCode?: string;
  readonly technologyId?: number;
  readonly region: EmployeeCapabilityRegion;
}

export interface IEmployeeCapabilityReferenceLineage {
  readonly employee: IEmployeeCapabilitySnapshot["employees"][number];
  readonly domain: IEmployeeCapabilitySnapshot["domains"][number];
  readonly specialization?: IEmployeeCapabilitySnapshot["specializations"][number];
  readonly technology?: NonNullable<IEmployeeCapabilitySnapshot["technologies"]>[number];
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
    if (!specializationCode && (!Number.isInteger(input.domainId) || input.domainId! <= 0)) {
      throw new Error("Lĩnh vực được chọn không hợp lệ.");
    }
    if (input.technologyId !== undefined && (!specializationCode || !Number.isInteger(input.technologyId) || input.technologyId <= 0)) {
      throw new Error("Công nghệ được chọn không hợp lệ.");
    }

    this.validateChoiceValues({
      employeeId: input.employeeId,
      specializationId: 1,
      region: input.region,
      maxSupportLevel: "L1",
      effectiveFrom: "2000-01-01",
      isActive: true,
    });

    const scope = specializationCode ? `SP:${specializationCode}` : `DM:${input.domainId}`;
    const technology = input.technologyId === undefined ? "" : `|TECH:${input.technologyId}`;
    return `EMP:${input.employeeId}|${scope}${technology}|RG:${input.region}`;
  }

  public static getSupportLevelRank(level: EmployeeCapabilityLevel): number {
    return LEVEL_RANK[level];
  }

  public static validateChoiceValues(draft: IEmployeeCapabilityDraft): void {
    if (!includes(EMPLOYEE_CAPABILITY_REGIONS, draft.region)) throw new Error("Khu vực không hợp lệ.");
    if (!includes(EMPLOYEE_CAPABILITY_LEVELS, draft.maxSupportLevel)) throw new Error("Cấp hỗ trợ không hợp lệ.");
  }

  public static validateBatchChoiceValues(batch: IEmployeeCapabilityBatchDraft): void {
    if (!batch.rows.length) throw new Error("Vui lòng thêm ít nhất một năng lực.");

    const scopes = new Set<string>();
    batch.rows.forEach((row) => {
      if (!Number.isInteger(row.domainId) || row.domainId <= 0) {
        throw new Error("Lĩnh vực được chọn không hợp lệ.");
      }
      if (row.specializationId !== undefined && (!Number.isInteger(row.specializationId) || row.specializationId <= 0)) {
        throw new Error("Chuyên môn được chọn không hợp lệ.");
      }
      if (row.technologyId !== undefined && (!row.specializationId || !Number.isInteger(row.technologyId) || row.technologyId <= 0)) {
        throw new Error("Công nghệ được chọn không hợp lệ.");
      }
      const scope = `${row.domainId}:${row.specializationId ?? ""}:${row.technologyId ?? ""}`;
      if (scopes.has(scope)) throw new Error("Không thể chọn trùng năng lực trong cùng một lần tạo.");
      scopes.add(scope);
      this.validateChoiceValues({
        employeeId: batch.employeeId,
        specializationId: row.specializationId,
        region: batch.region,
        maxSupportLevel: row.maxSupportLevel,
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

    const specialization = draft.specializationId === undefined ? undefined
      : snapshot.specializations.find((item) => item.id === Number(draft.specializationId));
    if (draft.specializationId !== undefined && !specialization) throw new Error("Chuyên môn được chọn không tồn tại.");
    if (specialization && !specialization.isActive) throw new Error("Chuyên môn được chọn không còn hoạt động.");

    const domainId = draft.domainId ?? specialization?.domainId;
    const domain = snapshot.domains.find((item) => item.id === domainId);
    if (!domain) throw new Error("Lĩnh vực được chọn không tồn tại.");
    if (!domain.isActive) throw new Error("Lĩnh vực được chọn không còn hoạt động.");
    if (specialization && specialization.domainId !== domain.id) {
      throw new Error(`Chuyên môn ${specialization.title} không thuộc Lĩnh vực đã chọn.`);
    }
    const technology = draft.technologyId === undefined ? undefined
      : snapshot.technologies?.find((item) => item.id === draft.technologyId);
    if (draft.technologyId !== undefined && (!technology?.isActive || !specialization || technology.specializationId !== specialization.id)) {
      throw new Error("Công nghệ không còn hoạt động hoặc không thuộc Chuyên môn đã chọn.");
    }
    return { employee, domain, specialization, technology };
  }

  public static validateBatchReferenceLineage(
    snapshot: IEmployeeCapabilitySnapshot,
    batch: IEmployeeCapabilityBatchDraft,
  ): readonly IEmployeeCapabilityReferenceLineage[] {
    return batch.rows.map((row) => {
      const lineage = this.validateReferenceLineage(snapshot, {
        employeeId: batch.employeeId,
        domainId: row.domainId,
        specializationId: row.specializationId,
        technologyId: row.technologyId,
        region: batch.region,
        maxSupportLevel: row.maxSupportLevel,
        effectiveFrom: batch.effectiveFrom,
        effectiveTo: batch.effectiveTo,
        isActive: batch.isActive,
      });
      return lineage;
    });
  }

  public static validateUpdateIdentity(existing: IEmployeeCapability, next: IEmployeeCapabilityDraft): void {
    const isSameIdentity = existing.employeeId === next.employeeId
      && existing.specializationId === next.specializationId
      && existing.technologyId === next.technologyId
      && (next.domainId === undefined ? existing.specializationId !== undefined : existing.domainId === next.domainId)
      && existing.region === next.region;
    if (!isSameIdentity) {
      throw new Error("Không thể thay đổi Nhân sự, Lĩnh vực, Chuyên môn, Công nghệ hoặc Khu vực của bản ghi đã tạo.");
    }
  }

  /** Missing detail is an undeclared scope, never a wildcard specialization. */
  public static isActiveTaxonomyCapability(capability: IEmployeeCapability, snapshot: IEmployeeCapabilitySnapshot): boolean {
    const domain = snapshot.domains.find((item) => item.id === capability.domainId);
    if (!domain?.isActive) return false;
    const specialization = snapshot.specializations.find((item) => item.id === capability.specializationId);
    if (capability.specializationId !== undefined && (!specialization?.isActive || specialization.domainId !== domain.id)) return false;
    if (capability.technologyId !== undefined) {
      const technology = snapshot.technologies?.find((item) => item.id === capability.technologyId);
      if (!technology?.isActive || !specialization || technology.specializationId !== specialization.id) return false;
    }
    return capability.projectId === undefined || snapshot.projects.some((item) => item.id === capability.projectId && item.isActive);
  }
}
