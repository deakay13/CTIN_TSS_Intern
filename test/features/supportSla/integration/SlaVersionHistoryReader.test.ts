import SlaVersionHistoryReader from "@features/supportSla/integration/SlaVersionHistoryReader";

describe("SlaVersionHistoryReader", () => {
  it("maps descending SharePoint revisions to labeled field changes", async () => {
    const getAuditHistory = jest.fn().mockResolvedValue({
      listName: "TSS_SLADefinitions",
      itemId: 12,
      versions: [
        {
          versionLabel: "2.0",
          created: new Date("2026-08-01T02:00:00.000Z"),
          createdByName: "Admin B",
          createdByEmail: "admin.b@example.test",
          fields: {
            SlaCode: "SLA-CRIT",
            ResponseMinutes: "20",
          },
        },
        {
          versionLabel: "1.0",
          created: new Date("2026-08-01T01:00:00.000Z"),
          createdByName: "Admin A",
          createdByEmail: "admin.a@example.test",
          fields: {
            SlaCode: "SLA-CRIT",
            ResponseMinutes: "30",
          },
        },
      ],
    });
    const reader = new SlaVersionHistoryReader({ getAuditHistory } as never);

    const result = await reader.getPolicyHistory(12);

    expect(getAuditHistory).toHaveBeenCalledWith("TSS_SLADefinitions", 12);
    expect(result.map((item) => item.versionLabel)).toEqual(["2.0", "1.0"]);
    expect(result[0].changes).toContainEqual({
      fieldName: "ResponseMinutes",
      fieldLabel: "Thời gian phản hồi",
      oldValue: "30",
      newValue: "20",
    });
  });

  it("rejects an invalid policy ID before calling SharePoint", async () => {
    const getAuditHistory = jest.fn();
    const reader = new SlaVersionHistoryReader({ getAuditHistory } as never);

    await expect(reader.getPolicyHistory(0)).rejects.toThrow("số nguyên dương");
    expect(getAuditHistory).not.toHaveBeenCalled();
  });
});
