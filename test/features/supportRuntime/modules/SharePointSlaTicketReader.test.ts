import ListRepository from "@core/repositories/ListRepository";
import SharePointSlaTicketReader from "@features/supportRuntime/modules/SharePointSlaTicketReader";

const severity = {
  Id: 15,
  SeverityCode: "Low",
  Level: "Low",
};

const ticket = (overrides: Record<string, unknown> = {}) => ({
  Id: 27,
  TicketCode: "TSS-202609-0004",
  ScopeResolutionState: "OutOfScope",
  SeverityId: severity,
  Status: "Assigned",
  Created: "2026-09-03T03:00:00.000Z",
  ...overrides,
});

describe("SharePointSlaTicketReader", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("reads an OutOfScope Ticket without requiring a ProjectId lookup", async () => {
    const getItemById = jest
      .spyOn(ListRepository.prototype as any, "getItemById")
      .mockResolvedValue(ticket());
    const reader = new SharePointSlaTicketReader({} as any);

    await expect(reader.getById(27)).resolves.toEqual(expect.objectContaining({
      id: 27,
      ticketCode: "TSS-202609-0004",
      projectId: 0,
      severity: "Low",
      status: "Assigned",
    }));
    expect(getItemById).toHaveBeenCalledWith(
      expect.any(String),
      27,
      expect.objectContaining({
        select: expect.arrayContaining(["ScopeResolutionState", "ProjectId/Id"]),
      }),
    );
  });

  it("keeps a malformed ProjectId blocking for an in-scope Ticket", async () => {
    jest
      .spyOn(ListRepository.prototype as any, "getItemById")
      .mockResolvedValue(ticket({ ScopeResolutionState: "Matched" }));
    const reader = new SharePointSlaTicketReader({} as any);

    await expect(reader.getById(27)).rejects.toThrow("Ticket has an invalid ProjectId lookup.");
  });
});
