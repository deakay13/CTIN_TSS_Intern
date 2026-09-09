import { SharePointTeamScopeRepository } from "@features/supportOrganization/repositories/SharePointTeamScopeRepository";

const choiceField = (choices: string[]) => ({ Choices: { results: choices }, TypeAsString: "Choice" });

function setup() {
  const repository = new SharePointTeamScopeRepository({} as any);
  const metadata = jest.spyOn(repository, "getItemsByUrl");
  const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({
    Id: 100, ScopeType: "DomainRouting", ScopeValueKey: "INFRA", Priority: 45, IsActive: true,
  });
  const updateItem = jest.spyOn(repository as any, "updateItem").mockResolvedValue({});
  const getScopeById = jest.spyOn(repository, "getScopeById").mockResolvedValue({
    id: "100", teamId: "7", teamCode: "T007", scopeType: "DomainRouting", scopeValueKey: "INFRA", priority: 45, isActive: true,
  });
  return { repository, metadata, addItem, updateItem, getScopeById };
}

const baseScope = { teamId: "7", teamCode: "T007", priority: 45, isActive: true };

describe("SharePointTeamScopeRepository schema compatibility", () => {
  afterEach(() => jest.restoreAllMocks());

  it("reads verified ScopeType metadata via getItemsByUrl with a small bounded page before writing DomainRouting", async () => {
    const { repository, metadata, addItem } = setup();
    metadata.mockResolvedValue({
      items: [choiceField(["Project", "Customer", "Technology", "Specialization", "DomainRouting", "Region", "SLA", "Severity", "Default"])],
    });

    await repository.addScope({ ...baseScope, scopeType: "DomainRouting", scopeValueKey: "INFRA" });

    expect(metadata).toHaveBeenCalledTimes(1);
    const url = new URL(metadata.mock.calls[0][0]);
    expect(url.pathname).toContain("fields");
    expect(url.searchParams.get("$filter")).toContain("ScopeType");
    expect(Number(url.searchParams.get("$top"))).toBeLessThan(5000);
    expect(addItem).toHaveBeenCalledTimes(1);
  });

  it("blocks writing DomainRouting when the Choice value is not yet configured, without writing the item", async () => {
    const { repository, metadata, addItem } = setup();
    metadata.mockResolvedValue({
      items: [choiceField(["Project", "Customer", "Technology", "Specialization", "Region", "SLA", "Severity", "Default"])],
    });

    await expect(repository.addScope({ ...baseScope, scopeType: "DomainRouting", scopeValueKey: "INFRA" }))
      .rejects.toThrow("DomainRouting");
    expect(addItem).not.toHaveBeenCalled();
  });

  it("blocks writing Specialization when metadata cannot be verified", async () => {
    const { repository, metadata, addItem } = setup();
    metadata.mockResolvedValue({ items: [] });

    await expect(repository.addScope({ ...baseScope, scopeType: "Specialization", scopeValueKey: "SYS-SRV-OS" }))
      .rejects.toThrow("Không thể xác minh");
    expect(addItem).not.toHaveBeenCalled();
  });

  it("does not query Choice metadata for scope types outside the rollout", async () => {
    const { repository, metadata, addItem } = setup();

    await repository.addScope({ ...baseScope, scopeType: "Project", scopeValueKey: "PRJ-01" });

    expect(metadata).not.toHaveBeenCalled();
    expect(addItem).toHaveBeenCalledTimes(1);
  });

  it("retries successfully after an admin adds the missing Choice, without caching the earlier failure", async () => {
    const { repository, metadata, addItem } = setup();
    metadata.mockResolvedValueOnce({ items: [choiceField(["Project", "Customer"])] });
    await expect(repository.addScope({ ...baseScope, scopeType: "DomainRouting", scopeValueKey: "INFRA" }))
      .rejects.toThrow();
    expect(addItem).not.toHaveBeenCalled();

    metadata.mockResolvedValueOnce({ items: [choiceField(["Project", "Customer", "DomainRouting"])] });
    await expect(repository.addScope({ ...baseScope, scopeType: "DomainRouting", scopeValueKey: "INFRA" }))
      .resolves.toMatchObject({ scopeType: "DomainRouting" });
    expect(metadata).toHaveBeenCalledTimes(2);
    expect(addItem).toHaveBeenCalledTimes(1);
  });

  it("does not corrupt a priority/status-only update on an existing DomainRouting rule", async () => {
    const { repository, metadata, updateItem, getScopeById } = setup();
    metadata.mockResolvedValue({ items: [choiceField(["DomainRouting"])] });

    await repository.updateScope("100", { scopeType: "DomainRouting", scopeValueKey: "INFRA", priority: 50, isActive: false });

    expect(updateItem).toHaveBeenCalledWith("TSS_TeamScopes", 100, expect.objectContaining({
      Priority: 50, IsActive: false, ScopeType: "DomainRouting", ScopeValueKey: "INFRA",
    }));
    expect(getScopeById).toHaveBeenCalledWith("100");
  });

  it("skips the Choice metadata check for a true priority/status-only update with no scopeType in the payload", async () => {
    const { repository, metadata, updateItem, getScopeById } = setup();

    await repository.updateScope("100", { priority: 60, isActive: false });

    expect(metadata).not.toHaveBeenCalled();
    expect(updateItem).toHaveBeenCalledWith("TSS_TeamScopes", 100, expect.objectContaining({
      Priority: 60, IsActive: false,
    }));
    expect(getScopeById).toHaveBeenCalledWith("100");
  });

  it("builds the correct single-record DomainRouting/Specialization write payload", async () => {
    const { repository, metadata, addItem } = setup();
    metadata.mockResolvedValue({ items: [choiceField(["DomainRouting", "Specialization"])] });

    await repository.addScope({ teamId: "7", teamCode: "T007", scopeType: "Specialization", scopeValueKey: "SYS-SRV-OS", priority: 40, isActive: true });

    expect(addItem.mock.calls[0][1]).toMatchObject({
      ScopeType: "Specialization",
      ScopeValueKey: "SYS-SRV-OS",
      Priority: 40,
      IsActive: true,
      TeamIdId: 7,
    });
  });
});
