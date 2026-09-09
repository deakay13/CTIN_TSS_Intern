import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "../../../../src/features/supportOrganization/domain/models/EmployeeCapability";
import { EmployeeCapabilityPolicy } from "../../../../src/features/supportOrganization/domain/policies/EmployeeCapabilityPolicy";

const draft: IEmployeeCapabilityDraft = {
  employeeId: 12,
  specializationId: 22,
  region: "Miền Bắc",
  maxSupportLevel: "L2",
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  effectiveTo: "2026-12-31T00:00:00.000Z",
  isActive: true,
};

const snapshot = (): IEmployeeCapabilitySnapshot => ({
  capabilities: [],
  employees: [{ id: 12, title: "Nguyễn Văn An", employeeCode: "EMP-12", isActive: true }],
  domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
  specializations: [{
    id: 22,
    code: "NETWORK-ROUTING",
    title: "Định tuyến mạng",
    domainId: 3,
    isActive: true,
  }],
  projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
});

const batchDraft: IEmployeeCapabilityBatchDraft = {
  employeeId: 12,
  rows: [{ domainId: 3, specializationId: 22, maxSupportLevel: "L2" }],
  region: "Miền Bắc",
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  effectiveTo: "2026-12-31T00:00:00.000Z",
  isActive: true,
};

describe("EmployeeCapabilityPolicy", () => {
  test("builds the canonical identity key without legacy role or project fields", () => {
    expect(EmployeeCapabilityPolicy.buildCapabilityKey({
      employeeId: 12,
      specializationCode: "NETWORK-ROUTING",
      region: "Miền Bắc",
    })).toBe("EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc");
  });

  test("only accepts the approved region and level choices for new records", () => {
    expect(EMPLOYEE_CAPABILITY_REGIONS).toEqual(["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"]);
    expect(EMPLOYEE_CAPABILITY_LEVELS).toEqual(["L1", "L2", "L3"]);
    expect(EMPLOYEE_CAPABILITY_ROLES).toEqual(["Engineer", "SeniorEngineer", "Support", "DomainLead", "Specialist"]);
    expect(() => EmployeeCapabilityPolicy.validateChoiceValues({ ...draft, region: "Khác" as any }))
      .toThrow("Khu vực không hợp lệ.");
    expect(() => EmployeeCapabilityPolicy.validateChoiceValues({ ...draft, maxSupportLevel: "L4" as any }))
      .toThrow("Cấp hỗ trợ không hợp lệ.");
  });

  test("rejects an effective period with an end before the start", () => {
    expect(() => EmployeeCapabilityPolicy.validateEffectivePeriod(
      "2026-08-25T00:00:00.000Z", "2026-08-24T00:00:00.000Z",
    )).toThrow("Ngày kết thúc không được trước ngày bắt đầu.");
  });

  test("requires an active employee, specialization, and parent domain", () => {
    const inactiveEmployee = {
      ...snapshot(),
      employees: [{ ...snapshot().employees[0], isActive: false }],
    };
    expect(() => EmployeeCapabilityPolicy.validateReferenceLineage(inactiveEmployee, draft))
      .toThrow("Nhân sự được chọn không còn hoạt động.");

    const inactiveSpecialization = {
      ...snapshot(),
      specializations: [{ ...snapshot().specializations[0], isActive: false }],
    };
    expect(() => EmployeeCapabilityPolicy.validateReferenceLineage(inactiveSpecialization, draft))
      .toThrow("Chuyên môn được chọn không còn hoạt động.");

    const inactiveDomain = {
      ...snapshot(),
      domains: [{ ...snapshot().domains[0], isActive: false }],
    };
    expect(() => EmployeeCapabilityPolicy.validateReferenceLineage(inactiveDomain, draft))
      .toThrow("Lĩnh vực được chọn không còn hoạt động.");
  });

  test("validates every batch row and confirms each specialization belongs to its selected domain", () => {
    expect(() => EmployeeCapabilityPolicy.validateBatchChoiceValues({ ...batchDraft, rows: [] }))
      .toThrow("Vui lòng thêm ít nhất một năng lực.");
    expect(() => EmployeeCapabilityPolicy.validateBatchChoiceValues({
      ...batchDraft,
      rows: [batchDraft.rows[0], batchDraft.rows[0]],
    })).toThrow("Không thể chọn trùng năng lực trong cùng một lần tạo.");

    const crossDomainSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot(),
      domains: [...snapshot().domains, { id: 4, title: "Ứng dụng", isActive: true }],
      specializations: [...snapshot().specializations, {
        id: 23,
        code: "CRM",
        title: "CRM",
        domainId: 4,
        isActive: true,
      }],
    };
    expect(() => EmployeeCapabilityPolicy.validateBatchReferenceLineage(crossDomainSnapshot, {
      ...batchDraft,
      rows: [...batchDraft.rows, { domainId: 3, specializationId: 23, maxSupportLevel: "L1" }],
    })).toThrow("Chuyên môn CRM không thuộc Lĩnh vực đã chọn.");
  });

  test("keeps the identity immutable after creation", () => {
    const existing = {
      id: 10,
      ...draft,
      capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:PRJ-CRM",
      employeeTitle: "Nguyễn Văn An",
      specializationTitle: "Định tuyến mạng",
      specializationCode: "NETWORK-ROUTING",
      domainId: 3,
      domainTitle: "Hạ tầng",
      capabilityRole: "Engineer",
      projectId: 35,
      projectTitle: "CRM",
      projectCode: "PRJ-CRM",
    };

    expect(() => EmployeeCapabilityPolicy.validateUpdateIdentity(existing, { ...draft, region: "Miền Nam" }))
      .toThrow("Không thể thay đổi Nhân sự, Lĩnh vực, Chuyên môn, Công nghệ hoặc Khu vực của bản ghi đã tạo.");
  });
});
