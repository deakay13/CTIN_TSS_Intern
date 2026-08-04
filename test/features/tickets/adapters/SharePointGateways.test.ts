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
    it("returns default priorities and ticket types", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const priorities = await catalog.getPriorities();
      const ticketTypes = await catalog.getTicketTypes();

      expect(priorities.length).toBeGreaterThan(0);
      expect(priorities[0].code).toBe("P1");
      expect(ticketTypes.length).toBeGreaterThan(0);
      expect(ticketTypes[0].code).toBe("Incident");
    });

    it("handles customer and project list queries gracefully", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const customers = await catalog.getCustomers();
      const projects = await catalog.getProjects(1);

      expect(Array.isArray(customers)).toBe(true);
      expect(Array.isArray(projects)).toBe(true);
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
    it("returns default SLA snapshot on empty response", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const snapshot = await slaRead.get(101);

      expect(snapshot).toBeDefined();
      expect(snapshot?.state).toBe("OnTrack");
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
  });
});
