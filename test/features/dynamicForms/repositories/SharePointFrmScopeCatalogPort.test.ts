import SharePointFrmScopeCatalogPort from "@features/dynamicForms/repositories/SharePointFrmScopeCatalogPort";

describe("DynamicForms - SharePointFrmScopeCatalogPort Test Suite", () => {
  const dummyContext: any = {
    pageContext: {
      web: {
        absoluteUrl: "https://ctin.sharepoint.com/sites/tss",
      },
    },
    spHttpClient: {
      get: jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ value: [] as any[] }),
      }),
    },
  };

  describe("isActiveScopeKey", () => {
    it("returns true for Default scope when valueKey is empty", async () => {
      const port = new SharePointFrmScopeCatalogPort(dummyContext);
      await expect(port.isActiveScopeKey("Default", "")).resolves.toBe(true);
      await expect(port.isActiveScopeKey("Default", "  ")).resolves.toBe(true);
      await expect(port.isActiveScopeKey("Default", "SOMETHING")).resolves.toBe(false);
    });

    it("validates Customer scope against IsActive field", async () => {
      const port = new SharePointFrmScopeCatalogPort(dummyContext);
      const getItems = jest.spyOn(port, "getItems").mockResolvedValue({
        items: [{ Id: 10, CustomerCode: "CUST-01", IsActive: true }],
      });

      await expect(port.isActiveScopeKey("Customer", "CUST-01")).resolves.toBe(true);
      expect(getItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          select: ["Id", "IsActive"],
        }),
      );
    });

    it("validates Project scope against ServiceStartDate and ServiceEndDate period instead of Status", async () => {
      const port = new SharePointFrmScopeCatalogPort(dummyContext);
      const now = new Date();
      const past = new Date(now.getTime() - 86400000 * 10).toISOString();
      const future = new Date(now.getTime() + 86400000 * 10).toISOString();

      jest.spyOn(port, "getItems").mockResolvedValueOnce({
        items: [{ Id: 101, ProjectCode: "PRJ-ACTIVE", ServiceStartDate: past, ServiceEndDate: future }],
      });

      await expect(port.isActiveScopeKey("Project", "PRJ-ACTIVE")).resolves.toBe(true);

      // Expired project
      const ancient = new Date(now.getTime() - 86400000 * 20).toISOString();
      const expired = new Date(now.getTime() - 86400000 * 10).toISOString();
      jest.spyOn(port, "getItems").mockResolvedValueOnce({
        items: [{ Id: 102, ProjectCode: "PRJ-EXPIRED", ServiceStartDate: ancient, ServiceEndDate: expired }],
      });

      await expect(port.isActiveScopeKey("Project", "PRJ-EXPIRED")).resolves.toBe(false);
    });
  });

  describe("listScopeOptions", () => {
    it("returns active projects within current service period", async () => {
      const port = new SharePointFrmScopeCatalogPort(dummyContext);
      const now = new Date();
      const past = new Date(now.getTime() - 86400000 * 5).toISOString();
      const future = new Date(now.getTime() + 86400000 * 5).toISOString();
      const ancient = new Date(now.getTime() - 86400000 * 20).toISOString();
      const expired = new Date(now.getTime() - 86400000 * 10).toISOString();

      jest.spyOn(port, "getItems").mockResolvedValue({
        items: [
          { Id: 101, ProjectCode: "PRJ-ACTIVE", ProjectName: "Active Network Project", ServiceStartDate: past, ServiceEndDate: future },
          { Id: 102, ProjectCode: "PRJ-EXPIRED", ProjectName: "Old Project", ServiceStartDate: ancient, ServiceEndDate: expired },
        ],
      });

      const options = await port.listScopeOptions("Project");
      expect(options).toEqual([
        { key: "PRJ-ACTIVE", text: "PRJ-ACTIVE - Active Network Project" },
      ]);
    });

    it("returns active customers", async () => {
      const port = new SharePointFrmScopeCatalogPort(dummyContext);
      jest.spyOn(port, "getItems").mockResolvedValue({
        items: [
          { Id: 1, CustomerCode: "CUST-01", CustomerName: "VNPT", IsActive: true },
        ],
      });

      const options = await port.listScopeOptions("Customer");
      expect(options).toEqual([
        { key: "CUST-01", text: "CUST-01 - VNPT" },
      ]);
    });
  });
});
