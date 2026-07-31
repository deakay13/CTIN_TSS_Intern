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
      ThresholdPercent: 80,
      ActionType: "L2",
    }]);

    const result = await repository.getAll();

    expect(result[0]).toEqual(expect.objectContaining({
      id: 4,
      slaDefinitionId: 12,
      action: "EscalateL2",
      recipients: [],
      isActive: true,
    }));
  });

  it("writes the verified internal names and choice value", async () => {
    const repository = new SlaWarningPolicyRepository({} as never);
    const addItem = jest.spyOn(repository, "addItem")
      .mockResolvedValue({ Id: 5 });
    const warning: ISlaWarningPolicyDefinition = {
      id: 0,
      slaDefinitionId: 12,
      milestone: "Resolution",
      thresholdPercent: 90,
      action: "EscalateL3",
      recipients: ["Team Lead"],
      isActive: true,
    };

    const result = await repository.save(warning);

    expect(addItem).toHaveBeenCalledWith("TSS_SLAWarnings", {
      Title: "12:Resolution:EscalateL3",
      SlaDefinitionIdId: 12,
      MilestoneType: "Resolution",
      ThresholdPercent: 90,
      ActionType: "L3",
    });
    expect(result.id).toBe(5);
  });
});
