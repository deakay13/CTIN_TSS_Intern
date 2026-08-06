import type { ISupportCatalogManagement } from "@features/supportCatalog";
import TicketCatalogValidationService from "@features/tickets/services/TicketCatalogValidationService";

const project = {
  id: 10,
  code: "HTKT-N-01",
  customerName: "North customer",
  owningRegion: "North" as const,
  customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
  customerServiceEndAt: new Date("2027-01-01T00:00:00.000Z"),
  isActive: true,
};

const createCatalog = (): jest.Mocked<ISupportCatalogManagement> => ({
  listProjects: jest.fn().mockResolvedValue([project]),
  saveProject: jest.fn(),
  listAssets: jest.fn().mockResolvedValue([{
    id: 20,
    assetCode: "AST-20",
    assetName: "Device 20",
    assetType: "Router",
    vendorName: "Cisco",
    partNumber: "PN-20",
    serialNumber: "SN-20",
    supportProjectId: project.id,
    status: "Operating",
  }]),
  saveAsset: jest.fn(),
  listCategories: jest.fn().mockResolvedValue([{ id: 30, code: "NETWORK", name: "Network", isActive: true }]),
  saveCategory: jest.fn(),
});

describe("TicketCatalogValidationService", () => {
  it("returns the active support project used to create a ticket", async () => {
    const service = new TicketCatalogValidationService(createCatalog());

    await expect(service.getActiveProject(project.id)).resolves.toEqual(project);
  });

  it("rejects a project outside its customer-service window", async () => {
    const catalog = createCatalog();
    catalog.listProjects.mockResolvedValue([{
      ...project,
      customerServiceEndAt: new Date("2026-06-30T00:00:00.000Z"),
    }]);
    const service = new TicketCatalogValidationService(catalog);

    await expect(service.getActiveProject(project.id, new Date("2026-07-22T00:00:00.000Z")))
      .rejects.toThrow("Support project service is not active at the ticket time.");
  });

  it("rejects a triage asset that belongs to another support project", async () => {
    const catalog = createCatalog();
    catalog.listProjects.mockResolvedValue([project, { ...project, id: project.id + 1, code: "HTKT-N-02" }]);
    const service = new TicketCatalogValidationService(catalog);

    await expect(service.validateTriageContext({
      supportProjectId: project.id + 1,
      assetId: 20,
      categoryId: 30,
    })).rejects.toThrow("Selected asset does not belong to the support project.");
  });

  it("rejects an inactive category during triage", async () => {
    const catalog = createCatalog();
    catalog.listCategories.mockResolvedValue([{ id: 30, code: "NETWORK", name: "Network", isActive: false }]);
    const service = new TicketCatalogValidationService(catalog);

    await expect(service.validateTriageContext({
      supportProjectId: project.id,
      categoryId: 30,
    })).rejects.toThrow("Selected support category is unavailable.");
  });

  it("rejects a retired asset during triage", async () => {
    const catalog = createCatalog();
    catalog.listAssets.mockResolvedValue([{
      id: 20,
      assetCode: "AST-20",
      assetName: "Device 20",
      assetType: "Router",
      vendorName: "Cisco",
      partNumber: "PN-20",
      serialNumber: "SN-20",
      supportProjectId: project.id,
      status: "Retired",
    }]);
    const service = new TicketCatalogValidationService(catalog);

    await expect(service.validateTriageContext({
      supportProjectId: project.id,
      categoryId: 30,
      assetId: 20,
    })).rejects.toThrow("Selected asset is unavailable.");
  });
});
