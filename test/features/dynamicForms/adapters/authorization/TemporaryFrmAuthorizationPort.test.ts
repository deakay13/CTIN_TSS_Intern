import TemporaryFrmAuthorizationPort from
  "@features/dynamicForms/adapters/authorization/TemporaryFrmAuthorizationPort";

describe("TemporaryFrmAuthorizationPort", () => {
  it("grants every FRM permission after loading any user", async () => {
    const port = new TemporaryFrmAuthorizationPort();

    await port.load("any-user@ctin.vn");

    expect(port.can("ViewTemplates")).toBe(true);
    expect(port.can("ManageTemplates")).toBe(true);
    expect(port.can("PublishTemplates")).toBe(true);
    expect(port.can("UseRuntimeForms")).toBe(true);
  });
});
