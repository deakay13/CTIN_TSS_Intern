import * as React from "react";
import { act, create } from "react-test-renderer";

import type { ISupportAccess } from "@features/supportAccess";
import type { IHrmCenterEmployee, ISupportOrganizationRepository } from "@features/supportOrganization";
import { useSupportOrganizationVM } from "@features/supportOrganization/viewmodels/useSupportOrganizationVM";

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

const Probe: React.FC<{ source: ISupportOrganizationRepository; onReady(vm: ReturnType<typeof useSupportOrganizationVM>): void }> = ({ source, onReady }) => {
  const vm = useSupportOrganizationVM({ actor, repository: source });
  onReady(vm);
  return null;
};

describe("useSupportOrganizationVM", () => {
  it("reloads the synchronized HRM directory after a permitted synchronization", async () => {
    const source = repository();
    let latest: ReturnType<typeof useSupportOrganizationVM> | undefined;
    create(React.createElement(Probe, { source, onReady: (vm) => { latest = vm; } }));
    await act(async () => { await Promise.resolve(); });

    await act(async () => { await latest!.synchronize(); });

    expect(source.synchronizeDirectory).toHaveBeenCalledTimes(1);
    expect(latest!.directory).toEqual([employee]);
  });
});
