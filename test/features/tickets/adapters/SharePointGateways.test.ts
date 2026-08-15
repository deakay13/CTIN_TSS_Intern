import {
  SharePointTicketCatalogGateway,
  SharePointTicketActivityQuery,
  SharePointTicketActivityAttachmentGateway,
  SharePointTicketSlaReadGateway,
  SharePointTicketWorkflowCapabilities,
} from "../../../../src/features/tickets";
import {
  TICKET_PERMISSION_ACTION_CODE_LIST,
  type TicketPermissionActionCode,
} from "@features/tickets/contracts/TicketAuthorization";
import { toPlainActivityText } from "@features/tickets/adapters/sharepointAdapter/sharePointActivityText";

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

    it("uses the SharePoint customer item Id as CustomerId and keeps CustomerCode as metadata", async () => {
      const catalog = new SharePointTicketCatalogGateway(dummyContext);
      const getAllItems = jest.spyOn(catalog, "getAllItems").mockResolvedValue([{
        Id: 52,
        CustomerCode: "CTIN-HN",
        CustomerName: "CTIN Hà Nội",
        IsActive: true,
      }]);

      await expect(catalog.getCustomers()).resolves.toEqual([{
        id: 52,
        code: "CTIN-HN",
        name: "CTIN Hà Nội",
        isActive: true,
      }]);
      expect(getAllItems).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          select: ["Id", "CustomerCode", "CustomerName", "IsActive"],
        }),
      );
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
    it("normalizes SharePoint rich text before activities reach the Ticket timeline", () => {
      expect(toPlainActivityText(
        '<div class="ExternalClass45D778D526F0437CA7342458D3AC8BF">TKT DONE&#58; hoàn tất &amp; xác nhận</div>',
      )).toBe("TKT DONE: hoàn tất & xác nhận");
      expect(toPlainActivityText("<div>Dòng 1<br>Dòng 2</div>"))
        .toBe("Dòng 1\nDòng 2");
    });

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

  describe("SharePointTicketActivityAttachmentGateway", () => {
    it("uses the Activity item as the native attachment owner", async () => {
      const gateway = new SharePointTicketActivityAttachmentGateway(dummyContext);
      const list = jest.fn().mockResolvedValue([]);
      const upload = jest.fn().mockResolvedValue({
        fileName: "evidence.pdf",
        serverRelativeUrl: "/evidence.pdf",
        absoluteUrl: "https://ctin.example/evidence.pdf",
      });
      (gateway as any).getAttachments = list;
      (gateway as any).uploadAttachment = upload;

      await gateway.list(42);
      await gateway.upload(42, "evidence.pdf", new ArrayBuffer(1));

      expect(list).toHaveBeenCalledWith("TSS_TicketActivities", 42);
      expect(upload).toHaveBeenCalledWith("TSS_TicketActivities", 42, "evidence.pdf", expect.any(ArrayBuffer));
    });
  });

  describe("SharePointTicketSlaReadGateway", () => {
    it("does not synthesize an SLA snapshot on empty response", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const snapshot = await slaRead.get(101);

      expect(snapshot).toBeUndefined();
    });

    it("loads SLA definitions directly instead of selecting unsupported lookup subfields", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const getAllItems = jest.spyOn(slaRead, "getAllItems")
        .mockResolvedValueOnce([{
          Id: 201,
          TicketId: { Id: 101 },
          SLADefinitionId: { Id: 301 },
          PolicyRevisionLabel: "3.0",
          SlaStatus: "On Track",
          ResponseDueAt: "2026-08-08T10:00:00.000Z",
        }])
        .mockResolvedValueOnce([{
          Id: 301,
          SlaCode: "SLA-P2",
          OData__UIVersionString: "4.0",
        }]);

      const result = await slaRead.getMany([101]);

      expect(result.snapshots.get(101)).toEqual(expect.objectContaining({
        policyCode: "SLA-P2",
        policyRevisionLabel: "3.0",
        policyVersion: 3,
        state: "OnTrack",
      }));
      expect(result.issues.size).toBe(0);
      const ticketSlaQuery = getAllItems.mock.calls[0][1] as { select?: readonly string[] };
      expect(ticketSlaQuery.select).toContain("PolicyRevisionLabel");
      expect(ticketSlaQuery.select).not.toContain("SLADefinitionId/Status");
      expect(ticketSlaQuery.select).not.toContain("SLADefinitionId/SlaCode");
      expect(getAllItems.mock.calls[1][0]).toBe("TSS_SLADefinitions");
      expect(getAllItems.mock.calls[1][1]).toEqual(expect.objectContaining({
        select: ["Id", "SlaCode", "OData__UIVersionString"],
      }));
    });

    it("chunks SLA reads to at most twenty Ticket IDs", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      const getAllItems = jest.spyOn(slaRead, "getAllItems")
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      const ids = Array.from({ length: 25 }, (_, index) => index + 1);

      const result = await slaRead.getMany(ids);

      expect(getAllItems).toHaveBeenCalledTimes(2);
      expect(result.snapshots.size).toBe(0);
      expect(result.issues.size).toBe(25);
      expect(result.issues.get(1)?.state).toBe("Missing");
      expect(result.issues.get(25)?.state).toBe("Missing");
      const firstFilter = String((getAllItems.mock.calls[0][1] as { filter?: string }).filter);
      expect((firstFilter.match(/TicketIdId eq/g) || [])).toHaveLength(20);
    });

    it("keeps valid snapshots when another SLA row is invalid", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      jest.spyOn(slaRead, "getAllItems")
        .mockResolvedValueOnce([
          { Id: 201, TicketId: { Id: 101 }, SLADefinitionId: { Id: 301 }, PolicyRevisionLabel: "1.0", SlaStatus: "On Track" },
          { Id: 202, TicketId: { Id: 102 }, SLADefinitionId: { Id: 301 }, PolicyRevisionLabel: "1.0", SlaStatus: "BROKEN" },
        ])
        .mockResolvedValueOnce([{ Id: 301, SlaCode: "SLA-P2", OData__UIVersionString: "1.0" }]);

      const result = await slaRead.getMany([101, 102]);

      expect(result.snapshots.get(101)?.state).toBe("OnTrack");
      expect(result.snapshots.has(102)).toBe(false);
      expect(result.issues.get(102)?.state).toBe("Invalid");
    });

    it("returns Unavailable issues instead of rejecting the whole batch", async () => {
      const slaRead = new SharePointTicketSlaReadGateway(dummyContext);
      jest.spyOn(slaRead, "getAllItems").mockRejectedValue(new Error("HTTP 503"));

      const result = await slaRead.getMany([101, 102]);

      expect(result.snapshots.size).toBe(0);
      expect(result.issues.get(101)).toEqual({ state: "Unavailable", message: "HTTP 503" });
      expect(result.issues.get(102)).toEqual({ state: "Unavailable", message: "HTTP 503" });
    });
  });

  describe("SharePointTicketWorkflowCapabilities", () => {
    const accessFor = (granted: readonly TicketPermissionActionCode[]) => ({
      canPerform: jest.fn(async (_actor: unknown, _ticket: unknown, action: TicketPermissionActionCode) => granted.includes(action)),
      canPerformMany: jest.fn(async (_actor: unknown, resources: readonly unknown[], _actions: readonly TicketPermissionActionCode[]) =>
        resources.map(() => TICKET_PERMISSION_ACTION_CODE_LIST.reduce<Record<TicketPermissionActionCode, boolean>>((matrix, action) => {
          matrix[action] = granted.includes(action);
          return matrix;
        }, {} as Record<TicketPermissionActionCode, boolean>))),
    });

    it("evaluates capabilities from action-specific RBAC v2 grants", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities(accessFor([
        "ticket.status.update",
        "ticket.resolve",
        "ticket.worklog.add",
        "ticket.milestone.record",
      ]));
      const result = await capabilities.get(
        { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: ["Agent"] },
        {
          id: 1,
          ticketNumber: "TKT-001",
          status: "InProgress",
          assignedTeamId: 7,
          primaryAssigneeId: "agent@ctin.vn",
        } as any,
      );

      expect(result.canWork).toBe(true);
      expect(result.canResolve).toBe(true);
      expect(result.canClose).toBe(false);
    });

    it("does not infer close permission from a legacy Manager role", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities(accessFor([]));
      const result = await capabilities.get(
        { userId: "mgr@ctin.vn", email: "mgr@ctin.vn", roles: ["Manager"] },
        { id: 1, ticketNumber: "TKT-001", status: "Resolved" } as any,
      );

      expect(result.canClose).toBe(false);
      expect(result.canWork).toBe(false);
    });

    it("evaluates approval actions from their own RBAC v2 grants", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities(accessFor(["ticket.approve", "ticket.reject_resolution"]));
      const result = await capabilities.get(
        { userId: "admin@ctin.vn", email: "admin@ctin.vn", roles: ["SystemAdmin"] },
        { id: 1, ticketNumber: "TKT-001", status: "PendingApproval" } as any,
      );

      expect(result.canApprove).toBe(true);
      expect(result.canReject).toBe(true);
    });

    it("keeps assignment available and work unavailable when Assigned has no primary assignee", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities(accessFor([
        "ticket.assign",
        "ticket.status.update",
      ]));
      const result = await capabilities.get(
        { userId: "dispatcher@ctin.vn", email: "dispatcher@ctin.vn", roles: [] },
        { id: 1, ticketNumber: "TKT-001", status: "Assigned", assignedTeamId: 7 } as any,
      );

      expect(result.canAssign).toBe(true);
      expect(result.canWork).toBe(false);
    });

    it("enables work only after Team and Primary Assignee are both present", async () => {
      const capabilities = new SharePointTicketWorkflowCapabilities(accessFor(["ticket.status.update"]));
      const result = await capabilities.get(
        { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] },
        { id: 1, ticketNumber: "TKT-001", status: "Assigned", assignedTeamId: 7, primaryAssigneeId: "agent@ctin.vn" } as any,
      );

      expect(result.canWork).toBe(true);
    });
  });

});
