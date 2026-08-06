import { SharePointTicketMasterDataGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketMasterDataGateway";

describe("SharePointTicketMasterDataGateway", () => {
  const context: any = {
    pageContext: { web: { absoluteUrl: "https://ctin.sharepoint.com/sites/tss" } },
    spHttpClient: {},
  };

  function arrangeGateway(project: { Status: string; ServiceStartDate: string; ServiceEndDate: string }): SharePointTicketMasterDataGateway {
    const gateway = new SharePointTicketMasterDataGateway(context);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 66, CustomerCode: "VIETTEL-SG", CustomerName: "VIETTEL-SG", IsActive: true })
      .mockResolvedValueOnce({
        Id: 61,
        CustomerId: { Id: 66 },
        ProjectCode: "CONMEO",
        ProjectName: "conmeo1",
        ...project,
      })
      .mockResolvedValueOnce({ Id: 2, SeverityCode: "SEV-2", Level: "Medium" });
    jest.spyOn(gateway, "getFieldChoices")
      .mockResolvedValueOnce(["P2"])
      .mockResolvedValueOnce(["Incident"]);
    return gateway;
  }

  const input = {
    customerId: 66,
    projectId: 61,
    severityId: 2,
    priority: "P2",
    ticketType: "Incident",
  };

  it("accepts the verified SharePoint active status 'Đang áp dụng'", async () => {
    const gateway = arrangeGateway({
      Status: "Đang áp dụng",
      ServiceStartDate: "2020-01-01T00:00:00.000Z",
      ServiceEndDate: "2099-12-31T23:59:59.000Z",
    });

    await expect(gateway.validateAndSnapshot(input)).resolves.toEqual(expect.objectContaining({
      customerId: 66,
      projectId: 61,
      projectCode: "CONMEO",
      projectName: "conmeo1",
    }));
  });

  it("still rejects an active-status project before its service start date", async () => {
    const gateway = arrangeGateway({
      Status: "Đang áp dụng",
      ServiceStartDate: "2099-01-01T00:00:00.000Z",
      ServiceEndDate: "2099-12-31T23:59:59.000Z",
    });

    await expect(gateway.validateAndSnapshot(input)).rejects.toThrow("Project #61 is outside its service period.");
  });
});
