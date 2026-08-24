import SharePointTicketParticipantRepository from "@features/tickets/adapters/sharepointAdapter/SharePointTicketParticipantRepository";

const context = {
  pageContext: {
    web: { absoluteUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat" },
  },
  spHttpClient: {},
} as any;

describe("SharePointTicketParticipantRepository", () => {
  it("writes both live required Person fields when adding a participant", async () => {
    const repository = new SharePointTicketParticipantRepository(context) as any;
    repository.ensureUser = jest.fn().mockResolvedValue(27);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 1 });

    await repository.add({
      ticketId: 101,
      participantLogin: "support@ctin.vn",
      role: "Collaborator",
    });

    expect(addItem).toHaveBeenCalledWith("TSS_TicketParticipants", {
      TicketIdId: 101,
      ParticipantId: 27,
      ParticipantIdId: 27,
      Role: "Collaborator",
      IsActive: true,
      ParticipantKey: "101:27:Collaborator",
    });
  });
});
