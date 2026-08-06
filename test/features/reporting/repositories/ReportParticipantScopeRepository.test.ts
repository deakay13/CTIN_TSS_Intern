import ReportParticipantScopeRepository from "../../../../src/features/reporting/repositories/ReportParticipantScopeRepository";

describe("ReportParticipantScopeRepository", () => {
  it("uses verified participant fields and follows participant pagination", async () => {
    const repository = new ReportParticipantScopeRepository({ spHttpClient: {} } as never);
    const getItems = jest.spyOn(repository, "getItems")
      .mockResolvedValueOnce({
        items: [{ TicketId: { Id: 7 } }, { TicketId: { Id: 3 } }],
        nextLink: "https://ctinhn.sharepoint.com/page-2",
      })
      .mockResolvedValueOnce({ items: [{ TicketId: { Id: 7 } }, { TicketId: { Id: 9 } }] });
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ TicketId: { Id: 7 } }, { TicketId: { Id: 9 } }],
    });

    await expect(repository.loadActiveTicketIds(" Reporter@CTIN.VN ")).resolves.toEqual([3, 7, 9]);
    expect(getItems).toHaveBeenCalledWith("TSS_TicketParticipants", expect.objectContaining({
      select: ["TicketId/Id"],
      expand: ["TicketId"],
      filter: "ParticipantKey eq 'reporter@ctin.vn' and IsActive eq 1",
      top: 500,
    }), undefined);
    expect(getItemsByUrl).toHaveBeenCalledWith("https://ctinhn.sharepoint.com/page-2", undefined);
  });

  it("fails closed when the participant row has no valid TicketId", async () => {
    const repository = new ReportParticipantScopeRepository({ spHttpClient: {} } as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ TicketId: { Id: 0 } }] });

    await expect(repository.loadActiveTicketIds("reporter@ctin.vn"))
      .rejects.toThrow("REPORT_DATA_SCOPE_SCHEMA_INVALID");
  });
});
