import SupportCatalogTicketUsageRepository from "@features/supportCatalog/repositories/SupportCatalogTicketUsageRepository";

describe("SupportCatalogTicketUsageRepository", () => {
  const createRepository = () => {
    const repository = Object.create(SupportCatalogTicketUsageRepository.prototype) as SupportCatalogTicketUsageRepository;
    return repository;
  };

  it("uses a bounded positive-status query for a Project and Device pair", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 90 }] });

    await expect(repository.hasOpenTickets({ projectId: 12, deviceId: 34 })).resolves.toBe(true);
    expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      select: ["Id"],
      top: 1,
      filter: expect.stringMatching(/Status eq 'New'.*ProjectIdId eq 12 and DeviceIdId eq 34/),
    }));
    expect(getItems.mock.calls[0][1].filter).not.toContain(" ne ");
  });

  it("returns false when only terminal or no Ticket rows match", async () => {
    const repository = createRepository();
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });

    await expect(repository.hasOpenTickets({ customerId: 5 })).resolves.toBe(false);
  });

  it("rejects an empty reference instead of scanning the Ticket list", async () => {
    const repository = createRepository();
    const getItems = jest.spyOn(repository, "getItems");

    await expect(repository.hasOpenTickets({})).rejects.toThrow("Cần ít nhất một tham chiếu MDM hợp lệ");
    expect(getItems).not.toHaveBeenCalled();
  });
});
