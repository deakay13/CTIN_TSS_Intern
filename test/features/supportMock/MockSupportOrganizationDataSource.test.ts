import type { ISupportStaff } from "@features/supportOrganization";
import MockSupportOrganizationDataSource from "@features/supportMock/MockSupportOrganizationDataSource";

const staff: ISupportStaff = {
  id: 1,
  employeeKey: "engineer@ctin.vn",
  emailSnapshot: "engineer@ctin.vn",
  displayNameSnapshot: "Kỹ sư HTKT",
  organizationRole: "SupportEngineer",
  supportLevel: "L1",
  supportedRegions: ["North"],
  isActive: true,
  effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
  configuredByEmail: "manager@ctin.vn",
  configuredAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("MockSupportOrganizationDataSource", () => {
  it("persists staff organization assignments while preserving effective dates", async () => {
    const storage = new Map<string, string>();
    const source = new MockSupportOrganizationDataSource(storage, [], [staff]);

    await expect(source.saveStaff({
      ...staff,
      employeeKey: "lead@ctin.vn",
      emailSnapshot: "lead@ctin.vn",
      displayNameSnapshot: "Trưởng nhóm HTKT",
      organizationRole: "RegionalLeader",
      supportLevel: undefined,
      supportedRegions: ["Central"],
      effectiveFrom: new Date("2026-07-23T00:00:00.000Z"),
      configuredByEmail: "manager@ctin.vn",
      configuredAt: new Date("2026-07-23T00:00:00.000Z"),
    })).resolves.toMatchObject({ id: 2, employeeKey: "lead@ctin.vn" });

    await expect(new MockSupportOrganizationDataSource(storage, [], []).getStaff()).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 2, effectiveFrom: new Date("2026-07-23T00:00:00.000Z") }),
    ]));
  });
});
