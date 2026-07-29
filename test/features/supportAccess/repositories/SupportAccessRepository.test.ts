import SupportAccessRepository from "@features/supportAccess/repositories/SupportAccessRepository";

describe("SupportAccessRepository", () => {
  it("maps a configured support staff profile from its SharePoint schema", async () => {
    const repository = new SupportAccessRepository(
      {} as never,
      "SupportStaffProfiles",
    );
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([
      {
        Id: 7,
        Employee: {
          EMail: "lead@ctin.vn",
          Title: "Regional Lead",
        },
        IsActive: true,
        Roles: { results: ["RegionalLead"] },
        HomeRegion: "North",
        PermittedRegions: { results: ["North", "Central"] },
        PermittedSupportProjectsId: { results: [11, 13] },
      },
    ]);

    const profile = await repository.findByEmail("lead@ctin.vn");

    expect(profile).toEqual({
      id: 7,
      email: "lead@ctin.vn",
      displayName: "Regional Lead",
      isActive: true,
      roles: ["RegionalLead"],
      homeRegion: "North",
      permittedRegions: ["North", "Central"],
      permittedSupportProjectIds: [11, 13],
      skillIds: [],
    });
    expect(getAllItems).toHaveBeenCalledWith(
      "SupportStaffProfiles",
      expect.objectContaining({
        filter: "Employee/EMail eq 'lead@ctin.vn'",
      }),
    );
  });

  it("fails explicitly when a profile has no valid home region", async () => {
    const repository = new SupportAccessRepository(
      {} as never,
      "SupportStaffProfiles",
    );
    jest.spyOn(repository, "getAllItems").mockResolvedValue([
      {
        Id: 7,
        Employee: { EMail: "lead@ctin.vn", Title: "Regional Lead" },
        HomeRegion: "Unassigned",
      },
    ]);

    await expect(repository.findByEmail("lead@ctin.vn")).rejects.toThrow(
      "invalid HomeRegion",
    );
  });

  it("fails explicitly when no legacy List title is injected", async () => {
    const repository = new SupportAccessRepository({} as never);

    await expect(repository.findByEmail("lead@ctin.vn")).rejects.toThrow(
      "Support access SharePoint List is unavailable.",
    );
  });
});
