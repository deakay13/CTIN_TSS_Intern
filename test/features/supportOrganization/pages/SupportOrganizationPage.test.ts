import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ISupportAccess } from "@features/supportAccess";
import type { IHrmCenterEmployee, ISupportOrganizationRepository } from "@features/supportOrganization";
import { SupportOrganizationPage } from "@features/supportOrganization/pages/SupportOrganizationPage";

const actor: ISupportAccess = {
  email: "manager@ctin.vn", displayName: "Manager", isActive: true,
  roles: ["OperationsManager"], permittedRegions: ["North", "Central", "South"], permittedSupportProjectIds: [], skillIds: [],
};
const employee: IHrmCenterEmployee = {
  employeeKey: "engineer@ctin.vn", email: "engineer@ctin.vn", displayName: "Kỹ sư HTKT",
  departments: [{ id: 1, code: "TTTK", name: "TTTK" }], membershipTypes: ["Member"], isInTttk: true,
  lastSyncedAt: new Date(), syncState: "Synced",
};
const repository = (): jest.Mocked<ISupportOrganizationRepository> => ({
  getDirectory: jest.fn().mockResolvedValue([employee]),
  synchronizeDirectory: jest.fn().mockResolvedValue({ synchronizedEmployees: [employee], removedEmployeeKeys: [] }),
  getStaff: jest.fn().mockResolvedValue([]),
  saveStaff: jest.fn(),
});

describe("SupportOrganizationPage", () => {
  it("shows the synchronized HRM directory and invokes synchronization from its command", async () => {
    const source = repository();
    const renderer = create(React.createElement(SupportOrganizationPage, { actor, repository: source }));
    await act(async () => { await Promise.resolve(); });

    expect(renderer.root.findByProps({ "data-hrm-employee": employee.employeeKey }).children).toContain(employee.displayName);
    await act(async () => { renderer.root.findByProps({ "aria-label": "Đồng bộ nhân sự TTTK" }).props.onClick(); });

    expect(source.synchronizeDirectory).toHaveBeenCalledTimes(1);
  });
});
