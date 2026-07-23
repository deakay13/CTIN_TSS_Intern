import type { ISupportAccess } from "@features/supportAccess";
import {
  SupportOrganizationService,
  type IHrmCenterEmployee,
  type ISupportOrganizationRepository,
} from "@features/supportOrganization";

const manager: ISupportAccess = {
  email: "manager@ctin.vn",
  displayName: "Manager",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const employee: IHrmCenterEmployee = {
  employeeKey: "engineer@ctin.vn",
  email: "engineer@ctin.vn",
  displayName: "Kỹ sư HTKT",
  departments: [{ id: 10, code: "TTTK-N", name: "TTTK Miền Bắc" }],
  membershipTypes: ["Member"],
  isInTttk: true,
  lastSyncedAt: new Date("2026-07-23T00:00:00.000Z"),
  syncState: "Synced",
};

const repository = (): jest.Mocked<ISupportOrganizationRepository> => ({
  getDirectory: jest.fn().mockResolvedValue([employee]),
  synchronizeDirectory: jest.fn().mockResolvedValue({ synchronizedEmployees: [employee], removedEmployeeKeys: [] }),
  getStaff: jest.fn().mockResolvedValue([]),
  saveStaff: jest.fn().mockImplementation(async (draft) => ({ ...draft, id: 1 })),
});

describe("SupportOrganizationService", () => {
  it("synchronizes the HRM directory only for organization managers", async () => {
    const source = repository();
    const service = new SupportOrganizationService(source);

    await expect(service.synchronize(manager)).resolves.toMatchObject({ synchronizedEmployees: [employee] });
    expect(source.synchronizeDirectory).toHaveBeenCalledTimes(1);
  });

  it("assigns an active HRM employee to technical support with a normalized snapshot", async () => {
    const source = repository();
    const service = new SupportOrganizationService(source);

    await expect(service.saveStaff(manager, {
      employeeKey: " ENGINEER@CTIN.VN ",
      organizationRole: "SupportEngineer",
      supportLevel: "L2",
      supportedRegions: ["North"],
      isActive: true,
      effectiveFrom: new Date("2026-07-23T00:00:00.000Z"),
    })).resolves.toMatchObject({
      employeeKey: employee.employeeKey,
      emailSnapshot: employee.email,
      displayNameSnapshot: employee.displayName,
      organizationRole: "SupportEngineer",
      configuredByEmail: manager.email,
    });
  });

  it("rejects allocation for an employee not synchronized from TTTK", async () => {
    const service = new SupportOrganizationService(repository());

    await expect(service.saveStaff(manager, {
      employeeKey: "outsider@ctin.vn",
      organizationRole: "SupportEngineer",
      supportedRegions: ["North"],
      isActive: true,
      effectiveFrom: new Date("2026-07-23T00:00:00.000Z"),
    })).rejects.toThrow("Employee is not an active TTTK directory member.");
  });
});
