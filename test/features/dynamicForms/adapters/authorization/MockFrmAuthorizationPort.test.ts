import MockFrmAuthorizationPort, {
  DEFAULT_MOCK_PERMISSIONS,
} from "@features/dynamicForms/adapters/authorization/MockFrmAuthorizationPort";
import type { FrmPermission } from "@features/dynamicForms";

describe("MockFrmAuthorizationPort", () => {
  it("grants all administrative and runtime permissions by default", () => {
    const auth = new MockFrmAuthorizationPort();
    for (const permission of DEFAULT_MOCK_PERMISSIONS) {
      expect(auth.can(permission)).toBe(true);
    }
  });

  it("respects restricted permissions list", () => {
    const auth = new MockFrmAuthorizationPort(["ViewTemplates", "UseRuntimeForms"]);
    expect(auth.can("ViewTemplates")).toBe(true);
    expect(auth.can("UseRuntimeForms")).toBe(true);
    expect(auth.can("ManageTemplates")).toBe(false);
    expect(auth.can("PublishTemplates")).toBe(false);
  });

  it("denies all permissions when actor is inactive", () => {
    const auth = new MockFrmAuthorizationPort(DEFAULT_MOCK_PERMISSIONS, false);
    expect(auth.can("ViewTemplates")).toBe(false);
    expect(auth.can("UseRuntimeForms")).toBe(false);
  });
});
