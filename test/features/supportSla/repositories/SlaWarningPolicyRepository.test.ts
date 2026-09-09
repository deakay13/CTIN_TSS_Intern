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
            ThresholdMinutes: 80,
      ActionType: "L2",
      RecipientTargets: ["Assignee", "TeamLead"],
      NotificationChannels: ["Email"],
      IsActive: true,
            WarningKey: "12:Response:80:L2",
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 4,
      slaDefinitionId: 12,
      action: "L2",
      recipientTargets: ["Assignee", "TeamLead"],
      isActive: true,
    }));
  });

  it("keeps TicketCreator as a valid persisted recipient target", async () => {
    const repository = new SlaWarningPolicyRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 5,
      SlaDefinitionId: { Id: 12 },
      MilestoneType: "Response",
      ThresholdMinutes: 15,
      ActionType: "Warn",
      RecipientTargets: ["TicketCreator"],
      NotificationChannels: ["Email"],
      IsActive: true,
      WarningKey: "12:Response:15:Warn",
    }]);

    const result = await repository.getAll();

    expect(result[0].recipientTargets).toEqual(["TicketCreator"]);
  });

  it("loads legacy rows with action-based recipients when RecipientTargets is not provisioned", async () => {
    const repository = new SlaWarningPolicyRepository({} as never);
    jest.spyOn(repository as never, "getFieldModes" as never).mockResolvedValue({
      recipientTargetsExists: false,
      recipientTargetsMultiple: false,
      notificationChannelsMultiple: true,
    } as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 9,
      SlaDefinitionId: { Id: 12 },
      MilestoneType: "Resolution",
      ThresholdMinutes: 120,
      ActionType: "Leadership",
      NotificationChannels: ["Email"],
      IsActive: true,
      WarningKey: "12:Resolution:120:Leadership",
    }]);

    const result = await repository.getAll();

    expect(getAllItems.mock.calls[0][1]?.select).not.toContain("RecipientTargets");
    expect(result[0].recipientTargets).toEqual(["Assignee", "TeamLead", "Leadership"]);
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
      thresholdMinutes: 90,
      action: "L3",
      recipientTargets: ["Assignee", "TeamLead"],
      notificationChannels: ["Email"],
      isActive: true,
      warningKey: "",
    };

    const result = await repository.save(warning);

    expect(addItem).toHaveBeenCalledWith("TSS_SLAWarnings", {
      Title: "Resolution - 90 phút - L3",
      SlaDefinitionIdId: 12,
      MilestoneType: "Resolution",
      ThresholdMinutes: 90,
      ActionType: "L3",
      RecipientTargets: { results: ["Assignee", "TeamLead"] },
      NotificationChannels: { results: ["Email"] },
      IsActive: true,
      WarningKey: "12:Resolution:90:L3",
    });
    expect(result.id).toBe(5);
  });
});
