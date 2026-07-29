import SlaPolicyRepository from "@features/supportSla/repositories/SlaPolicyRepository";

describe("SlaPolicyRepository", () => {
  it("queries and maps SeverityId as a lookup rather than a Choice field", async () => {
    const repository = new SlaPolicyRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [{
        Id: 7,
        Code: "SLA-N-MAJOR",
        SupportProjectId: 12,
        SeverityId: {
          Id: 3,
          SeverityCode: "Major",
          Level: "3",
        },
        CalendarType: "AlwaysOn",
        ResponseMinutes: 30,
        OnsiteMinutes: 60,
        WorkaroundMinutes: 120,
        ResolutionMinutes: 240,
        UpdateMinutes: 30,
        WarningPercent: 50,
        RiskPercent: 80,
        Version: 2,
        IsActive: true,
      }],
    });

    const policy = await repository.findActiveByProjectAndSeverity(12, "Major");

    expect(getItems).toHaveBeenCalledWith(
      "TSS_SLADefinitions",
      expect.objectContaining({
        expand: ["SeverityId"],
        filter: "SupportProjectId eq 12 and SeverityId/SeverityCode eq 'Major' and IsActive eq 1",
      }),
    );
    expect(policy).toEqual({
      id: 7,
      code: "SLA-N-MAJOR",
      supportProjectId: 12,
      severityId: 3,
      severity: "Major",
      severityLevel: "3",
      calendarType: "AlwaysOn",
      responseMinutes: 30,
      onsiteMinutes: 60,
      workaroundMinutes: 120,
      resolutionMinutes: 240,
      updateMinutes: 30,
      warningPercent: 50,
      riskPercent: 80,
      version: 2,
      isActive: true,
    });
  });
});
