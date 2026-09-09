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
  it('batches region reads for a page and does not issue per-ticket catalog requests', async () => {
    jest.spyOn(ListRepository.prototype as any, 'getItems').mockResolvedValue({
      items: [ticket({ ProjectId: { Id: 7 }, CustomerId: { Id: 8 } }), ticket({ Id: 28, ProjectId: { Id: 7 }, CustomerId: { Id: 8 } })],
    });
    const batch = jest.spyOn(ListRepository.prototype as any, 'getAllItems').mockImplementation(async (list: unknown) =>
      list === 'TSS_Projects' ? [{ Id: 7, Region: 'Miền Nam' }] : [{ Id: 8, Region: 'Miền Bắc' }]);
    const single = jest.spyOn(ListRepository.prototype as any, 'getItemById');
    const result = await new SharePointSlaTicketReader({} as any).getPage();
    expect(result.items.map((item) => item.region)).toEqual(['Miền Nam', 'Miền Nam']);
    expect(batch).toHaveBeenCalledTimes(2);
    expect(batch).toHaveBeenCalledWith('TSS_Projects', { select: ['Id', 'Region'], filter: 'Id eq 7', top: 100 });
    expect(single).not.toHaveBeenCalled();
  });

  it('does not fall back to customer region if the project read fails', async () => {
    jest.spyOn(ListRepository.prototype as any, 'getItemById').mockImplementation(async (list: unknown) => {
      if (list === 'TSS_Projects') throw new Error('Unavailable');
      if (list === 'TSS_Customers') return { Id: 8, Region: 'Miền Nam' };
      return ticket({ ProjectId: { Id: 7 }, CustomerId: { Id: 8 } });
    });
    expect((await new SharePointSlaTicketReader({} as any).getById(27))?.region).toBeUndefined();
  });
  it.each([
    ['Miền Nam', 'Miền Bắc', 'Miền Nam'],
    [undefined, 'Miền Nam', 'Miền Nam'],
    [undefined, undefined, undefined],
  ])('uses the actual ticket catalog regions project=%s customer=%s', async (projectRegion, customerRegion, expected) => {
    const get = jest.spyOn(ListRepository.prototype as any, 'getItemById')
      .mockImplementation(async (list: unknown) => {
        if (list === 'TSS_Projects') return { Id: 7, Region: projectRegion };
        if (list === 'TSS_Customers') return { Id: 8, Region: customerRegion };
        return ticket({ ProjectId: { Id: 7 }, CustomerId: { Id: 8 } });
      });
    const reader = new SharePointSlaTicketReader({} as any);
    expect((await reader.getById(27))?.region).toBe(expected);
    expect(get).toHaveBeenCalledWith(expect.any(String), 27, expect.objectContaining({
      select: expect.arrayContaining(['CustomerId/Id', 'ProjectSnapshotJson', 'CustomerSnapshotJson']),
      expand: expect.arrayContaining(['CustomerId']),
    }));
  });

  it('fails closed on malformed snapshots and unavailable catalogs without hiding the ticket', async () => {
    jest.spyOn(ListRepository.prototype as any, 'getItemById').mockImplementation(async (list: unknown) => {
      if (list !== 'TSS_Tickets') throw new Error('Unavailable');
      return ticket({ ProjectId: { Id: 7 }, CustomerId: { Id: 8 }, ProjectSnapshotJson: '{broken' });
    });
    const reader = new SharePointSlaTicketReader({} as any);
    expect((await reader.getById(27))?.region).toBeUndefined();
  });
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

  it("reads the SharePoint Created By email for creator notifications", async () => {
    jest.spyOn(ListRepository.prototype as any, "getItemById").mockResolvedValue(ticket({
      Author: { Id: 18, EMail: "creator@ctin.vn" },
    }));
    const reader = new SharePointSlaTicketReader({} as any);

    await expect(reader.getById(27)).resolves.toEqual(expect.objectContaining({
      createdByEmail: "creator@ctin.vn",
    }));
    expect(ListRepository.prototype.getItemById).toHaveBeenCalledWith(
      expect.any(String),
      27,
      expect.objectContaining({
        select: expect.arrayContaining(["Author/EMail"]),
        expand: expect.arrayContaining(["Author"]),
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
