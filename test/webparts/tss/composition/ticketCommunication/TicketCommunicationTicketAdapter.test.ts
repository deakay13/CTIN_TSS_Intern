import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ITicketActor, ITicketQueryService, ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";
import type { IVendorCommunicationProfile } from "@features/ticketCommunication/contracts/TicketCommunicationContracts";
import { VendorProfileResolutionPolicy } from "@features/ticketCommunication/policies/VendorProfileResolutionPolicy";
import { TicketCommunicationTicketAdapter } from "../../../../../src/webparts/tss/composition/ticketCommunication/TicketCommunicationTicketAdapter";

describe("TicketCommunicationTicketAdapter", () => {
  it("uses the authorized Ticket query and rejects a different caller identity", async () => {
    const actor: ITicketActor = { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] };
    const ticket = {
      id: 10,
      ticketCode: "TSS-10",
      requesterEmail: "customer@example.com",
      participants: [],
    } as unknown as ITicketReadModel;
    const getDetail = jest.fn().mockResolvedValue(ticket);
    const queryService = { getDetail } as unknown as ITicketQueryService;
    const store = { appendActivity: jest.fn() };
    const context = {} as WebPartContext;
    const adapter = new TicketCommunicationTicketAdapter(context, store, "https://tenant.example/TSS.aspx", queryService, actor);

    await expect(adapter.getTicket(10, "other@ctin.vn")).resolves.toBeUndefined();
    expect(getDetail).not.toHaveBeenCalled();

    await expect(adapter.getTicket(10, "AGENT@CTIN.VN")).resolves.toMatchObject({
      ticketId: 10,
      requesterEmail: "customer@example.com",
      customerDomains: ["example.com"],
    });
    expect(getDetail).toHaveBeenCalledWith(10, actor);
  });

  it("resolves regionKey from the live TSS_Customers catalog instead of a stale ticket snapshot", async () => {
    const actor: ITicketActor = { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] };
    const ticket = {
      id: 11,
      ticketCode: "TSS-11",
      requesterEmail: "customer@example.com",
      customerId: 52,
      regionKey: "STALE-SNAPSHOT-REGION",
      participants: [],
    } as unknown as ITicketReadModel;
    const getDetail = jest.fn().mockResolvedValue(ticket);
    const queryService = { getDetail } as unknown as ITicketQueryService;
    const store = { appendActivity: jest.fn() };
    const context = {} as WebPartContext;
    const adapter = new TicketCommunicationTicketAdapter(context, store, "https://tenant.example/TSS.aspx", queryService, actor);
    const getAllItems = jest.spyOn(adapter, "getAllItems").mockResolvedValue([{ Id: 52, Region: "Miền Bắc" }]);

    await expect(adapter.getTicket(11, "agent@ctin.vn")).resolves.toMatchObject({
      customerId: 52,
      regionKey: "Miền Bắc",
    });
    expect(getAllItems).toHaveBeenCalledWith("TSS_Customers", { select: ["Id", "Region"], filter: "Id eq 52", top: 1 });
  });

  it("does not query the catalog when the ticket has no customerId, keeping whatever regionKey the ticket already carries", async () => {
    const actor: ITicketActor = { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] };
    const ticket = {
      id: 12,
      ticketCode: "TSS-12",
      requesterEmail: "customer@example.com",
      regionKey: "ONLY-KNOWN-REGION",
      participants: [],
    } as unknown as ITicketReadModel;
    const getDetail = jest.fn().mockResolvedValue(ticket);
    const queryService = { getDetail } as unknown as ITicketQueryService;
    const store = { appendActivity: jest.fn() };
    const context = {} as WebPartContext;
    const adapter = new TicketCommunicationTicketAdapter(context, store, "https://tenant.example/TSS.aspx", queryService, actor);
    const getAllItems = jest.spyOn(adapter, "getAllItems");

    await expect(adapter.getTicket(12, "agent@ctin.vn")).resolves.toMatchObject({ regionKey: "ONLY-KNOWN-REGION" });
    expect(getAllItems).not.toHaveBeenCalled();
  });

  describe("composed with VendorProfileResolutionPolicy for Project scope", () => {
    const actor: ITicketActor = { userId: "agent@ctin.vn", email: "agent@ctin.vn", roles: [] };
    const now = "2026-09-06T00:00:00Z";
    const policy = new VendorProfileResolutionPolicy();

    function buildProfile(scopeKey: string): IVendorCommunicationProfile {
      return {
        id: 1,
        version: "1",
        profileKey: "profile-1",
        profileName: "Vendor Profile",
        vendorId: 1,
        to: [{ address: "vendor@example.com", source: "Profile" }],
        cc: [],
        senderMailbox: "vendor@example.com",
        replyTo: [{ address: "vendor@example.com", source: "Profile" }],
        scopeType: "Project",
        scopeKey,
        priority: 1,
        isActive: true,
      };
    }

    async function resolveForTicket(ticket: ITicketReadModel, scopeKey: string) {
      const getDetail = jest.fn().mockResolvedValue(ticket);
      const queryService = { getDetail } as unknown as ITicketQueryService;
      const store = { appendActivity: jest.fn() };
      const context = {} as WebPartContext;
      const adapter = new TicketCommunicationTicketAdapter(context, store, "https://tenant.example/TSS.aspx", queryService, actor);
      jest.spyOn(adapter, "getItemById").mockResolvedValue({});

      const snapshot = await adapter.getTicket(ticket.id, "agent@ctin.vn");
      if (!snapshot) throw new Error("snapshot must resolve");
      return policy.resolve([buildProfile(scopeKey)], snapshot, now);
    }

    it("resolves by project code, not numeric ID, when the snapshot carries a code", async () => {
      const ticket = {
        id: 20,
        ticketCode: "TSS-20",
        requesterEmail: "customer@example.com",
        projectId: 37,
        projectSnapshot: { id: 37, code: " PRJ-A " },
        participants: [],
      } as unknown as ITicketReadModel;

      const result = await resolveForTicket(ticket, "prj-a");
      expect(result.state).toBe("Resolved");
    });

    it("resolves by numeric project ID when there is no projectSnapshot", async () => {
      const ticket = {
        id: 21,
        ticketCode: "TSS-21",
        requesterEmail: "customer@example.com",
        projectId: 37,
        participants: [],
      } as unknown as ITicketReadModel;

      const result = await resolveForTicket(ticket, "37");
      expect(result.state).toBe("Resolved");
    });

    it("resolves by numeric project ID when the snapshot code is an empty string", async () => {
      const ticket = {
        id: 22,
        ticketCode: "TSS-22",
        requesterEmail: "customer@example.com",
        projectId: 37,
        projectSnapshot: { id: 37, code: "" },
        participants: [],
      } as unknown as ITicketReadModel;

      const result = await resolveForTicket(ticket, "37");
      expect(result.state).toBe("Resolved");
    });

    it("does not fall back to numeric project ID when the snapshot code is whitespace-only", async () => {
      const ticket = {
        id: 23,
        ticketCode: "TSS-23",
        requesterEmail: "customer@example.com",
        projectId: 37,
        projectSnapshot: { id: 37, code: "   " },
        participants: [],
      } as unknown as ITicketReadModel;

      const result = await resolveForTicket(ticket, "37");
      expect(result.state).toBe("NotFound");
    });
  });
});
