import type { IDepartmentSPItem } from "@core/repositories";
import { HrmCenterDirectoryService } from "@features/supportOrganization";

const departments: IDepartmentSPItem[] = [
  {
    Id: 1,
    Code: "TTTK",
    Title: "Trung tâm triển khai",
    Members: { results: [{ EMail: "center.member@ctin.vn", Title: "Center Member" }] },
  },
  {
    Id: 2,
    Code: "TTTK-N",
    Title: "TTTK Miền Bắc",
    ParentDepartment: { Id: 1 },
    Manager: { results: [{ EMail: "lead@ctin.vn", Title: "North Lead" }] },
    Members: { results: [{ EMail: "center.member@ctin.vn", Title: "Center Member" }] },
  },
  {
    Id: 3,
    Code: "TTTK-N-OPS",
    Title: "TTTK Bắc Operations",
    ParentDepartment: { Id: 2 },
    Collaborators: { results: [{ EMail: "ops@ctin.vn", Title: "Ops Engineer" }] },
  },
];

describe("HrmCenterDirectoryService", () => {
  it("flattens the complete TTTK department tree and deduplicates employees by email", () => {
    const service = new HrmCenterDirectoryService();

    const employees = service.getCenterEmployees(departments, "tttk", new Date("2026-07-23T00:00:00.000Z"));

    expect(employees).toEqual(expect.arrayContaining([
      expect.objectContaining({ employeeKey: "center.member@ctin.vn", departments: expect.arrayContaining([expect.objectContaining({ id: 1 }), expect.objectContaining({ id: 2 })]) }),
      expect.objectContaining({ employeeKey: "lead@ctin.vn", membershipTypes: ["Manager"] }),
      expect.objectContaining({ employeeKey: "ops@ctin.vn", departments: [expect.objectContaining({ id: 3 })] }),
    ]));
    expect(employees).toHaveLength(3);
  });

  it("rejects a missing configured TTTK department", () => {
    expect(() => new HrmCenterDirectoryService().getCenterEmployees(departments, "UNKNOWN", new Date()))
      .toThrow("Configured HRM support center 'UNKNOWN' was not found.");
  });
});
