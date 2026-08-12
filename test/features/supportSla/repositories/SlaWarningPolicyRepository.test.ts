import {
  SlaWarningPolicyRepository,
  type ISlaWarningPolicyDefinition,
} from "@features/supportSla";

describe("SlaWarningPolicyRepository", () => {
  it("maps SharePoint L2 to the domain escalation action", async () => {
    const repository = new SlaWarningPolicyRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 4,
      SlaDefinitionId: { Id: 12 },
      MilestoneType: "Response",
      ThresholdType: "Percent",
      ThresholdPercent: 80,
      ActionType: "L2",
      RecipientPermissionSets: [{ Id: 3, Title: "Kỹ sư hỗ trợ", PermissionSetCode: "TKT_AGENT" }],
      NotificationChannels: ["Email"],
      IsActive: true,
      WarningKey: "12:Response:Percent:80:EscalateL2",
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 4,
      slaDefinitionId: 12,
      action: "EscalateL2",
      recipientPermissionSets: [{ id: 3, code: "TKT_AGENT", title: "Kỹ sư hỗ trợ" }],
      isActive: true,
    }));
  });

  it("writes the verified internal names and choice value", async () => {
    const repository = new SlaWarningPolicyRepository({} as never);
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 5 });
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const warning: ISlaWarningPolicyDefinition = {
      id: 0,
      slaDefinitionId: 12,
      milestone: "Resolution",
      thresholdType: "Percent",
      thresholdPercent: 90,
      action: "EscalateL3",
      recipientPermissionSets: [{ id: 3, code: "ADM_TEAM_LEAD", title: "Trưởng nhóm" }],
      notificationChannels: ["Email", "Teams"],
      isActive: true,
      warningKey: "",
    };

    const result = await repository.save(warning);

    expect(addItem).toHaveBeenCalledWith("TSS_SLAWarnings", {
      Title: "Resolution - 90% - EscalateL3",
      SlaDefinitionIdId: 12,
      MilestoneType: "Resolution",
      ThresholdType: "Percent",
      ThresholdPercent: 90,
      ThresholdMinutes: null,
      ActionType: "EscalateL3",
      RecipientPermissionSetsId: { results: [3] },
      NotificationChannels: { results: ["Email", "Teams"] },
      IsActive: true,
      WarningKey: "12:Resolution:Percent:90:EscalateL3",
    });
    expect(result.id).toBe(5);
  });
});
