import SharePointFrmTicketSampleQueryAdapter from
  "../../../../src/features/supportRuntime/modules/SharePointFrmTicketSampleQueryAdapter";

describe("SharePointFrmTicketSampleQueryAdapter", () => {
  it("loads one cached TSS employee phone map for email-template ticket samples", async () => {
    const tickets = {
      getTeamQueue: jest.fn().mockResolvedValue({
        items: [{
          id: 8,
          ticketCode: "TSS-0008",
          subject: "Mất kết nối",
          status: "Assigned",
          severityId: 3,
          primaryAssigneeName: "Nguyễn Văn Kỹ Sư",
          primaryAssigneeId: "agent@ctin.vn",
        }],
      }),
    };
    const adapter = new SharePointFrmTicketSampleQueryAdapter(
      tickets as never,
      {} as never,
      {} as never,
    ) as any;
    jest.spyOn(adapter.severities, "getAllItems").mockResolvedValue([
      { Id: 3, SeverityCode: "High" },
    ]);
    const employeeQuery = jest.spyOn(adapter.employees, "getAllItems").mockResolvedValue([
      { Email: "agent@ctin.vn", Phone: "0901000000" },
    ]);

    await expect(adapter.listSamples()).resolves.toEqual([
      expect.objectContaining({
        assigneeName: "Nguyễn Văn Kỹ Sư",
        assigneeEmail: "agent@ctin.vn",
        assigneePhone: "0901000000",
      }),
    ]);
    expect(employeeQuery).toHaveBeenCalledWith(
      "TSS_Employees",
      expect.objectContaining({ select: ["Email", "Phone"], top: 100 }),
    );
  });
});
