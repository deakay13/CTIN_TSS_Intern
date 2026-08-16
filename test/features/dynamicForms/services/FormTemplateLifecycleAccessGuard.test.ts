import FormTemplateLifecycleAccessGuard from "@features/dynamicForms/services/FormTemplateLifecycleAccessGuard";

const customerScopeTemplate = { scope: { type: "Customer", valueKey: "CUS-A" } } as any;

describe("FormTemplateLifecycleAccessGuard", () => {
  it("fails closed when permission or scope access is absent", async () => {
    const guard = new FormTemplateLifecycleAccessGuard(
      { can: () => false, canAccessScope: () => false } as any,
      { isActiveScopeKey: jest.fn().mockResolvedValue(true) } as any,
    );
    expect(() => guard.require("ManageTemplates")).toThrow("Cần quyền");
    expect(() => guard.requireScopeAccess("ManageTemplates", customerScopeTemplate.scope)).toThrow("phạm vi dữ liệu");
  });

  it("rejects inactive non-default scope and does not query Default", async () => {
    const isActiveScopeKey = jest.fn().mockResolvedValue(false);
    const guard = new FormTemplateLifecycleAccessGuard(
      { can: () => true, canAccessScope: () => true } as any,
      { isActiveScopeKey } as any,
    );
    await expect(guard.requireActiveScope(customerScopeTemplate)).rejects.toThrow("không hoạt động");
    await guard.requireActiveScope({ scope: { type: "Default" } } as any);
    expect(isActiveScopeKey).toHaveBeenCalledTimes(1);
  });
});
