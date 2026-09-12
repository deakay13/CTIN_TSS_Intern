import { SharePointTicketAssigneeNameResolver } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAssigneeNameResolver";
import type { ITicketReadModel } from "@features/tickets/contracts/ITicketContracts";

const mockContext = {
  pageContext: {
    web: { absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat" },
  },
  spHttpClient: {},
} as any;

const createMockTicket = (id: number, assigneeEmail?: string, assigneeName?: string): ITicketReadModel => ({
  id,
  ticketCode: `TKT-2026-00000${id}`,
  subject: `Ticket ${id}`,
  source: "Portal",
  status: "Assigned",
  createdAt: new Date("2026-09-01"),
  primaryAssigneeId: assigneeEmail,
  primaryAssigneeName: assigneeName,
});

describe("SharePointTicketAssigneeNameResolver", () => {
  beforeEach(() => {
    SharePointTicketAssigneeNameResolver.clearCache();
    jest.clearAllMocks();
  });

  it("prioritizes Title from TSS_Employees over unaccented name per HRM rule", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    const getAllItemsSpy = jest.spyOn(resolver, "getAllItems").mockResolvedValue([
      {
        Title: "Nguyễn Tiến Đạt",
        FullName: "Nguyen Tien Dat HRM",
        Email: "datnt@ctin.vn",
        EmployeeKey: "EMP001",
      },
    ]);

    const tickets = [createMockTicket(1, "datnt@ctin.vn", "Nguyen Tien Dat")];
    const enriched = await resolver.enrichTickets(tickets);

    expect(getAllItemsSpy).toHaveBeenCalledTimes(1);
    expect(enriched[0].primaryAssigneeName).toBe("Nguyễn Tiến Đạt");
  });

  it("falls back to FullName when Title is empty", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    jest.spyOn(resolver, "getAllItems").mockResolvedValue([
      {
        Title: "   ",
        FullName: "Nguyễn Văn Minh",
        Email: "minhnv@ctin.vn",
      },
    ]);

    const tickets = [createMockTicket(2, "minhnv@ctin.vn", "Nguyen Van Minh")];
    const enriched = await resolver.enrichTickets(tickets);

    expect(enriched[0].primaryAssigneeName).toBe("Nguyễn Văn Minh");
  });

  it("uses in-memory cache and avoids redundant SharePoint queries for previously seen assignees", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    const getAllItemsSpy = jest.spyOn(resolver, "getAllItems").mockResolvedValue([
      {
        Title: "Lê Văn Triết",
        Email: "trietlv@ctin.vn",
      },
    ]);

    const tickets1 = [createMockTicket(1, "trietlv@ctin.vn", "Le Van Triet")];
    const enriched1 = await resolver.enrichTickets(tickets1);
    expect(enriched1[0].primaryAssigneeName).toBe("Lê Văn Triết");
    expect(getAllItemsSpy).toHaveBeenCalledTimes(1);

    // Second call with same email should hit cache
    const tickets2 = [createMockTicket(2, "trietlv@ctin.vn", "Le Van Triet")];
    const enriched2 = await resolver.enrichTickets(tickets2);
    expect(enriched2[0].primaryAssigneeName).toBe("Lê Văn Triết");
    expect(getAllItemsSpy).toHaveBeenCalledTimes(1);
  });

  it("preserves fallback name when employee is not found in TSS_Employees", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    jest.spyOn(resolver, "getAllItems").mockResolvedValue([]);

    const tickets = [createMockTicket(1, "unknown@ctin.vn", "Unknown User")];
    const enriched = await resolver.enrichTickets(tickets);

    expect(enriched[0].primaryAssigneeName).toBe("Unknown User");
  });

  it("enriches a single ticket via enrichTicket", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    jest.spyOn(resolver, "getAllItems").mockResolvedValue([
      {
        Title: "Phạm Thị Bình",
        Email: "binhpt@ctin.vn",
      },
    ]);

    const ticket = createMockTicket(5, "binhpt@ctin.vn", "Pham Thi Binh");
    const enriched = await resolver.enrichTicket(ticket);

    expect(enriched?.primaryAssigneeName).toBe("Phạm Thị Bình");
  });

  it("handles undefined or unassigned tickets gracefully", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    const getAllItemsSpy = jest.spyOn(resolver, "getAllItems");

    expect(await resolver.enrichTicket(undefined)).toBeUndefined();

    const unassigned = [createMockTicket(1)];
    const enriched = await resolver.enrichTickets(unassigned);
    expect(enriched[0].primaryAssigneeName).toBeUndefined();
    expect(getAllItemsSpy).not.toHaveBeenCalled();
  });

  it("handles SharePoint query errors gracefully without breaking caller", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    jest.spyOn(resolver, "getAllItems").mockRejectedValue(new Error("SharePoint network timeout"));

    const tickets = [createMockTicket(1, "datnt@ctin.vn", "Nguyen Tien Dat")];
    const enriched = await resolver.enrichTickets(tickets);

    // Original ticket should be preserved intact
    expect(enriched[0].primaryAssigneeName).toBe("Nguyen Tien Dat");
  });

  it("chunks queries by 20 when more than 20 unique emails are requested", async () => {
    const resolver = new SharePointTicketAssigneeNameResolver(mockContext);
    const getAllItemsSpy = jest.spyOn(resolver, "getAllItems").mockResolvedValue([]);

    const emails = Array.from({ length: 25 }, (_, i) => `user${i + 1}@ctin.vn`);
    const tickets = emails.map((email, i) => createMockTicket(i + 1, email, `User ${i + 1}`));

    await resolver.enrichTickets(tickets);

    // 25 items chunked by 20 => 2 calls
    expect(getAllItemsSpy).toHaveBeenCalledTimes(2);
  });
});
