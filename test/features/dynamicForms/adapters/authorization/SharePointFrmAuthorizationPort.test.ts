import SharePointFrmAuthorizationPort from
  "@features/dynamicForms/adapters/authorization/SharePointFrmAuthorizationPort";

describe("SharePointFrmAuthorizationPort", () => {
  const employee = (overrides: Record<string, unknown> = {}) => ({
    Id: 1,
    Email: "admin@ctin.vn",
    IsTssActive: true,
    ...overrides,
  });

  it("grants every FRM permission to an active SystemAdmin without team membership", async () => {
    const port = new SharePointFrmAuthorizationPort({} as any);
    jest.spyOn(port, "getItems").mockResolvedValue({
      items: [employee({ TssRole: "SystemAdmin" })],
    });
    const teamMembers = jest.spyOn(port, "getAllItems").mockResolvedValue([]);

    await port.load("ADMIN@ctin.vn");

    expect(teamMembers).not.toHaveBeenCalled();
    expect(port.can("ViewTemplates")).toBe(true);
    expect(port.can("ManageTemplates")).toBe(true);
    expect(port.can("PublishTemplates")).toBe(true);
    expect(port.can("UseRuntimeForms")).toBe(true);
  });

  it("does not treat team membership roles as FRM application roles", async () => {
    const port = new SharePointFrmAuthorizationPort({} as any);
    jest.spyOn(port, "getItems").mockResolvedValue({
      items: [employee({ TssRole: "SupportAgent" })],
    });
    jest.spyOn(port, "getAllItems").mockResolvedValue([
      { MemberRole: "PrimaryLeader" },
    ]);

    await port.load("admin@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(false);
    expect(port.can("ManageTemplates")).toBe(false);
  });

  it("denies an inactive SystemAdmin", async () => {
    const port = new SharePointFrmAuthorizationPort({} as any);
    jest.spyOn(port, "getItems").mockResolvedValue({
      items: [employee({ IsTssActive: false, TssRole: "SystemAdmin" })],
    });

    await port.load("admin@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(false);
    expect(port.can("ManageTemplates")).toBe(false);
  });
});
