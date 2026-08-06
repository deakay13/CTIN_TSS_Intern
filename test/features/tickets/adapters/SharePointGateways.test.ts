import {
  SharePointTicketCatalogGateway,
  SharePointTicketActivityQuery,
  SharePointTicketSlaReadGateway,
  SharePointTicketWorkflowCapabilities,
} from "../../../../src/features/tickets";

describe("SharePoint Gateways Unit Test Suite", () => {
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
      post: jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ value: [] as any[] }),
      }),
    },
  };

  describe("SharePointTicketCatalogGateway", () => {
    it("does not synthesize priorities or ticket types when SharePoint returns no rows", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const priorities = await catalog.getPriorities();
      const ticketTypes = await catalog.getTicketTypes();

      expect(priorities).toEqual([]);
      expect(ticketTypes).toEqual([]);
    });

    it("handles customer and project list queries gracefully", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const customers = await catalog.getCustomers();
      const projects = await catalog.getProjects(1);

      expect(Array.isArray(customers)).toBe(true);
      expect(Array.isArray(projects)).toBe(true);
    });

    it("loads projects stored with the verified legacy active status for the selected customer", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([
        {
          Id: 101,
          CustomerId: { Id: 52 },
          ProjectCode: "DA-2026-001",
          ProjectName: "Dự án Bảo trì Hệ thống Mạng VNPT 2026",
          Status: "Đang áp dụng",
        },
        {
          Id: 102,
          CustomerId: { Id: 52 },
          ProjectCode: "DRAFT-001",
          ProjectName: "Draft project",
          Status: "Draft",
        },
      ]);

      const projects = await catalog.getProjects(52);

      expect(projects).toEqual([
        {
          id: 101,
          customerId: 52,
          code: "DA-2026-001",
          name: "Dự án Bảo trì Hệ thống Mạng VNPT 2026",
          isActive: true,
        },
      ]);
      expect(getAllItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          filter: "(Status eq 'Active' or Status eq 'Đang áp dụng') and CustomerIdId eq 52",
          expand: ["CustomerId"],
        }),
      );
    });
  });

  describe("SharePointTicketActivityQuery", () => {
    it("queries activity logs by ticketId and returns empty array on empty response", async () => {
      const activityQuery = new SharePointTicketActivityQuery(dummyContext);
      const logs = await activityQuery.list(101);

      expect(Array.isArray(logs)).toBe(true);
    });

    it("returns empty array for invalid ticketId", async () => {
      const activityQuery = new SharePointTicketActivityQuery(dummyContext);
      const logs = await activityQuery.list(0);

      expect(logs).toEqual([]);
    });
  });

  describe("SharePointTicketSlaReadGateway", () => {
    it("does not synthesize an SLA snapshot on empty response", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const snapshot = await slaRead.get(101);

      expect(snapshot).toBeUndefined();
    });
  });

  describe("SharePointTicketWorkflowCapabilities", () => {
    it("evaluates capabilities for Agent on InProgress ticket", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities();
      const result = await capabilities.get(
        { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: ["Agent"] },
        { id: 1, ticketNumber: "TKT-001", status: "InProgress" } as any,
      );

      expect(result.canWork).toBe(true);
      expect(result.canResolve).toBe(true);
      expect(result.canClose).toBe(false);
    });

    it("evaluates capabilities for Manager on Resolved ticket", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities();
      const result = await capabilities.get(
        { userId: "mgr@ctin.vn", email: "mgr@ctin.vn", roles: ["Manager"] },
        { id: 1, ticketNumber: "TKT-001", status: "Resolved" } as any,
      );

      expect(result.canClose).toBe(true);
      expect(result.canWork).toBe(false);
    });

    it("recognizes the persisted SystemAdmin role for approval actions", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities();
      const result = await capabilities.get(
        { userId: "admin@ctin.vn", email: "admin@ctin.vn", roles: ["SystemAdmin"] },
        { id: 1, ticketNumber: "TKT-001", status: "PendingApproval" } as any,
      );

      expect(result.canApprove).toBe(true);
      expect(result.canReject).toBe(true);
    });
  });
});
