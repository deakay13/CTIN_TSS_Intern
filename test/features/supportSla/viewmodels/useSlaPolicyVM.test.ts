import type { ISupportAccess } from "@features/supportAccess";
import type { ISlaPolicy } from "@features/supportCatalog";
import { SlaPolicyService, type ISlaPolicyCatalog } from "@features/supportSla";
import { useSlaPolicyVM } from "@features/supportSla/viewmodels/useSlaPolicyVM";
import { renderHook } from "../../../helpers/renderHook";
import { act } from "react-test-renderer";

const access: ISupportAccess = {
  email: "manager@example.test", displayName: "Manager", isActive: true,
  roles: ["OperationsManager"], permittedRegions: ["North"], permittedSupportProjectIds: [], skillIds: [],
};

const policy: ISlaPolicy = {
  id: 1, code: "SLA-N-HIGH", supportProjectId: 101, severity: "High", calendarType: "AlwaysOn",
  responseMinutes: 30, warningPercent: 50, riskPercent: 80, version: 1, isActive: true,
};

class FakeCatalog implements ISlaPolicyCatalog {
  public policies = [policy];
  public async getAll() { return this.policies.map((item) => ({ ...item })); }
  public async getById(id: number) { return this.policies.find((item) => item.id === id); }
  public async findActiveByProjectAndSeverity() { return this.policies[0]; }
  public async publish(next: Omit<ISlaPolicy, "id">, replacedId?: number) {
    this.policies = this.policies.map((item) => item.id === replacedId ? { ...item, isActive: false } : item);
    const published = { ...next, id: 2 }; this.policies.push(published); return published;
  }
  public async retire(id: number) { const item = this.policies.find((value) => value.id === id)!; item.isActive = false; return { ...item }; }
}

describe("useSlaPolicyVM", () => {
  it("publishes a version then reloads the policy list", async () => {
    const catalog = new FakeCatalog();
    const hook = await renderHook(
      () => useSlaPolicyVM({ actor: access, catalog, service: new SlaPolicyService(catalog) }),
      {},
    );

    const { id: _id, version: _version, isActive: _isActive, ...input } = policy;
    await act(async () => {
      await hook.getResult().publish({ ...input, code: "SLA-N-HIGH-V2", responseMinutes: 20 });
    });

    expect(hook.getResult().policies).toContainEqual(expect.objectContaining({ id: 2, version: 2, isActive: true }));
  });
});
